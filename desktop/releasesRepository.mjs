/** Repository whose releases update the application: in CI, the one that builds it. */
export const RELEASES_REPOSITORY = process.env.GITHUB_REPOSITORY ?? 'Tito-Pinardo/game-art-downloader';
