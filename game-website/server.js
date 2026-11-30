
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();

const CLIENT_ID = process.env.IGDB_CLIENT_ID;
const CLIENT_SECRET = process.env.IGDB_CLIENT_SECRET;
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

let accessToken = null;
let tokenExpiresAt = 0;

// Get a Twitch app access token
async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  const response = await fetch(
    "https://id.twitch.tv/oauth2/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: "client_credentials",
      }),
    }
  );

  if (!response.ok) {
    throw new Error("Failed to get Twitch access token");
  }

  const data = await response.json();

  accessToken = data.access_token;

  // Refresh a little before expiration
  tokenExpiresAt =
    Date.now() + (data.expires_in - 60) * 1000;

  return accessToken;
}

// API route: search games
app.get("/api/games", async (req, res) => {
  try {
    const search = String(req.query.q || "").trim();

    if (!search) {
      return res.json([]);
    }

    if (search.length > 100) {
      return res.status(400).json({
        error: "Search is too long",
      });
    }

    const token = await getAccessToken();

    // Escape characters used by the IGDB query syntax
    const safeSearch = search
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"');

    const query = `
      search "${safeSearch}";
      fields name, cover.url, first_release_date, genres.name;
      limit 20;
    `;

    const response = await fetch(
      "https://api.igdb.com/v4/games",
      {
        method: "POST",
        headers: {
          "Client-ID": CLIENT_ID,
          "Authorization": `Bearer ${token}`,
          "Content-Type": "text/plain",
          "Accept": "application/json",
        },
        body: query,
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error("IGDB error:", errorText);

      return res.status(response.status).json({
        error: "IGDB request failed",
      });
    }

    const games = await response.json();

    res.json(games);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Something went wrong",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Website running at http://localhost:${PORT}`);
});

// Keep active quiz answers on the server
const quizRounds = new Map();

// GET /api/round - generate four random characters
app.get("/api/round", async (req, res) => {
  try {
    const token = await getAccessToken();

    const response = await fetch(
      "https://api.igdb.com/v4/characters",
      {
        method: "POST",
        headers: {
          "Client-ID": CLIENT_ID,
          "Authorization": `Bearer ${token}`,
          "Content-Type": "text/plain",
          "Accept": "application/json",
        },
        body: `
          fields name, mug_shot.url, games.name;
          where mug_shot != null & games != null;
          limit 100;
        `,
      }
    );

    if (!response.ok) {
      throw new Error(await response.text());
    }

    const characters = await response.json();

    // Only keep characters with an image and at least one game
    const usable = characters.filter(
      c => c.name && c.mug_shot?.url && c.games?.length
    );

    // Shuffle the results
    usable.sort(() => Math.random() - 0.5);

    const selected = usable.slice(0, 4);

    if (selected.length < 4) {
      throw new Error("Not enough characters found");
    }

    // Store correct answers privately on the backend
    const roundId = require("crypto").randomUUID();

    quizRounds.set(roundId, {
      answers: selected.map(c => ({
        character: c.name,
        game: c.games[0].name,
      })),
      createdAt: Date.now(),
    });

    // Return pictures only
    res.json({
      roundId,
      characters: selected.map(c => ({
        image: c.mug_shot.url.startsWith("//")
          ? "https:" + c.mug_shot.url.replace("t_thumb", "t_720p")
          : c.mug_shot.url.replace("t_thumb", "t_720p"),
      })),
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create quiz round" });
  }
});

// POST /api/guess - check the player's answers
app.post("/api/guess", express.json(), (req, res) => {
  const { roundId, guesses } = req.body;

  const round = quizRounds.get(roundId);

  if (!round) {
    return res.status(404).json({
      error: "Quiz round not found or expired",
    });
  }

  if (!Array.isArray(guesses) || guesses.length !== 4) {
    return res.status(400).json({
      error: "You must submit four guesses",
    });
  }

  const normalize = value =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const results = round.answers.map((answer, index) => {
    const characterCorrect =
      normalize(guesses[index]?.character) ===
      normalize(answer.character);

    const gameCorrect =
      normalize(guesses[index]?.game) ===
      normalize(answer.game);

    return {
      characterCorrect,
      gameCorrect,
      character: answer.character,
      game: answer.game,
      points: Number(characterCorrect) + Number(gameCorrect),
    };
  });

  const score = results.reduce(
    (total, result) => total + result.points,
    0
  );

  quizRounds.delete(roundId);

  res.json({
    score,
    maxScore: 8,
    results,
  });
});