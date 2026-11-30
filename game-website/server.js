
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
