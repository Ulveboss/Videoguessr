
require("dotenv").config();

const express = require("express");
const path = require("path");
const crypto = require("crypto");

const app = express();

const PORT = process.env.PORT || 3000;
const CLIENT_ID = process.env.IGDB_CLIENT_ID;
const CLIENT_SECRET = process.env.IGDB_CLIENT_SECRET;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Missing IGDB_CLIENT_ID or IGDB_CLIENT_SECRET in .env");
  process.exit(1);
}

// Store quiz rounds on the server
const quizRounds = new Map();

// Twitch access token
let accessToken = null;
let tokenExpiresAt = 0;

async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    grant_type: "client_credentials"
  });

  const response = await fetch(
    `https://id.twitch.tv/oauth2/token?${params.toString()}`,
    { method: "POST" }
  );

  if (!response.ok) {
    throw new Error("Twitch authentication failed: " + await response.text());
  }

  const data = await response.json();

  accessToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;

  return accessToken;
}

// Helper for IGDB requests
async function igdbRequest(endpoint, query) {
  const token = await getAccessToken();

  const response = await fetch(
    `https://api.igdb.com/v4/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Client-ID": CLIENT_ID,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "text/plain"
      },
      body: query
    }
  );

  if (!response.ok) {
    throw new Error(
      `IGDB ${endpoint} error (${response.status}): ${await response.text()}`
    );
  }

  return response.json();
}

// Generate a quiz round
app.get("/api/round", async (req, res) => {
  try {
    const difficulty = req.query.difficulty || "medium";

    const ranges = {
      easy: { min: 100, max: Infinity },
      medium: { min: 10, max: 100 },
      hard: { min: 0, max: 10 }
    };

    if (!ranges[difficulty]) {
      return res.status(400).json({
        error: "Invalid difficulty"
      });
    }

    const characters = await igdbRequest(
      "characters",
      `
        fields name, mug_shot.url, games.name, games.follows;
        where mug_shot != null & games != null;
        limit 500;
      `
    );

    // Prepare usable characters
    const candidates = characters
      .filter(c =>
        c.name &&
        c.mug_shot?.url &&
        Array.isArray(c.games) &&
        c.games.length > 0
      )
      .map(c => {
        const games = c.games
          .filter(g => g.name)
          .sort((a, b) => (b.follows || 0) - (a.follows || 0));

        return {
          name: c.name,
          image: c.mug_shot.url,
          game: games[0]?.name,
          popularity: games[0]?.follows || 0
        };
      })
      .filter(c => c.game);

    const difficultyCandidates = candidates.filter(c =>
      c.popularity >= ranges[difficulty].min &&
      c.popularity < ranges[difficulty].max
    );

    // Fall back to all characters if the difficulty pool is too small
    const pool = difficultyCandidates.length >= 4
      ? difficultyCandidates
      : candidates;

    console.log("Characters returned by IGDB:", characters.length);
    console.log("Usable characters:", candidates.length);
    console.log("Difficulty matches:", difficultyCandidates.length);

    // Shuffle characters
    pool.sort(() => Math.random() - 0.5);

    const selected = pool.slice(0, 4);

    if (selected.length < 4) {
      return res.status(503).json({
        error: "IGDB did not return enough usable characters."
      });
    }

    const roundId = crypto.randomUUID();

    quizRounds.set(roundId, {
      answers: selected.map(c => ({
        character: c.name,
        game: c.game
      })),
      createdAt: Date.now()
    });

    res.json({
      roundId,
      characters: selected.map(c => ({
        image: c.image.replace("t_thumb", "t_720p")
      }))
    });

  } catch (error) {
    console.error("Round error:", error);

    res.status(500).json({
      error: "Could not generate quiz",
      details: error.message
    });
  }
});

// Autocomplete suggestions
app.get("/api/suggest", async (req, res) => {
  try {
    const type = req.query.type;
    const query = String(req.query.q || "").trim();

    if (!["character", "game"].includes(type)) {
      return res.status(400).json({
        error: "Invalid suggestion type"
      });
    }

    if (query.length < 2) {
      return res.json([]);
    }

    // Escape characters that could interfere with the IGDB query
    const safeQuery = query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

    const endpoint = type === "character" ? "characters" : "games";

    const matches = await igdbRequest(
      endpoint,
      `
        search "${safeQuery}";
        fields id, name;
        limit 10;
      `
    );

    res.json(matches);

  } catch (error) {
    console.error("Suggestion error:", error);

    res.status(500).json({
      error: "Could not load suggestions",
      details: error.message
    });
  }
});

// Check quiz answers
app.post("/api/guess", (req, res) => {
  try {
    const { roundId, guesses } = req.body;

    if (!roundId || !Array.isArray(guesses) || guesses.length !== 4) {
      return res.status(400).json({
        error: "Invalid submission"
      });
    }

    const round = quizRounds.get(roundId);

    if (!round) {
      return res.status(404).json({
        error: "Quiz round not found. Please start a new round."
      });
    }

    // Remove round after submission
    quizRounds.delete(roundId);

    function normalize(value) {
      return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    }

    let score = 0;

    const results = round.answers.map((answer, index) => {
      const guess = guesses[index] || {};

      const characterCorrect =
        normalize(guess.character) === normalize(answer.character);

      const gameCorrect =
        normalize(guess.game) === normalize(answer.game);

      if (characterCorrect) score++;
      if (gameCorrect) score++;

      return {
        characterCorrect,
        gameCorrect,
        correctCharacter: answer.character,
        correctGame: answer.game
      };
    });

    res.json({
      score,
      maxScore: 8,
      results
    });

  } catch (error) {
    console.error("Guess error:", error);

    res.status(500).json({
      error: "Could not check answers"
    });
  }
});

// Clean up old quiz rounds every so often
setInterval(() => {
  const expirationTime = Date.now() - 30 * 60 * 1000;

  for (const [id, round] of quizRounds.entries()) {
    if (round.createdAt < expirationTime) {
      quizRounds.delete(id);
    }
  }
}, 5 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
