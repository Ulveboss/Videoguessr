export function SetupNeeded() {
  return (
    <section className="setup" aria-labelledby="setup-title">
      <h1 id="setup-title" tabIndex={-1}>
        No game data yet
      </h1>
      <p>
        The game reads its games, screenshots and characters from <code>public/data</code>. Create those files from IGDB
        with your Twitch app credentials:
      </p>
      <ol>
        <li>
          Copy <code>.env.example</code> to <code>.env</code> and fill in <code>TWITCH_CLIENT_ID</code> and{' '}
          <code>TWITCH_CLIENT_SECRET</code>.
        </li>
        <li>
          Run <code>npm run dataset</code>. It takes about a minute.
        </li>
        <li>Reload this page.</li>
      </ol>
    </section>
  )
}

export function LoadError({ message }: { message: string }) {
  return (
    <section className="setup" aria-labelledby="error-title">
      <h1 id="error-title" tabIndex={-1}>
        The game data didn't load
      </h1>
      <p>{message}</p>
      <p>Reload the page to try again. If you run the server yourself, check that the files in data/ are there.</p>
    </section>
  )
}
