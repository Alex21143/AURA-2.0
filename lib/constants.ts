/** Prefix for ids of playlists created by the user (stored locally in the browser). */
export const USER_PLAYLIST_PREFIX = "my-";

export type RouteParams<T extends Record<string, string>> = { params: Promise<T> };
export type RouteProps<T extends Record<string, string>> = RouteParams<T> & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
