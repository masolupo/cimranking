export type Cosmetics = {
  crown: string | null;
  frame: string | null;
  title: string | null;
  aura?: string | null;
  /** stile della targhetta del titolo (asset_key): "rainbow" o "title" (dorata) */
  title_style?: string | null;
};

export type PlayerCard = Cosmetics & {
  id: string;
  display_name: string;
  avatar_url: string | null;
  coins: number;
  banned?: boolean;
};

export type LeaderboardRow = Cosmetics & {
  player_id: string;
  /**
   * posizione con pari merito: stessi punti = stessa posizione (1, 1, 2, ...).
   * null = "in valutazione": meno di RATING.minMatches partite.
   */
  rank: number | null;
  played: number;
  wins: number;
  points: number;
  win_rate: number;
  display_name: string;
  avatar_url: string | null;
};

export type Game = {
  id: string;
  name: string;
  slug: string;
  cover_path: string | null;
  created_by: string;
  created_at: string;
};

export type ShopItem = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  type: "crown" | "frame" | "title" | "theme" | "aura" | "background";
  price: number;
  asset_key: string;
  sort: number;
};

export type ItemOffer = {
  id: string;
  item_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  created_at: string;
};

export type MatchRow = {
  id: string;
  played_at: string;
  created_at: string;
  created_by: string;
  notes: string | null;
  game: { name: string; slug: string; cover_path: string | null } | null;
  match_players: { player_id: string; position: number | null }[];
  match_winners: { player_id: string }[];
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  coins: number;
  onboarded: boolean;
  is_admin: boolean;
  banned: boolean;
  preferences: Record<string, unknown>;
};
