export type MemberProfile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
};

export type PublicComment = {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  profiles?: Pick<MemberProfile, "display_name" | "avatar_url"> | null;
};

export type CulturalPost = {
  id: string;
  title: string;
  caption: string;
  category: string;
  location: string;
  media_type: "image" | "video";
  media_url: string;
  thumbnail_url: string | null;
  created_at: string;
  published?: boolean;
  comments?: PublicComment[];
  reaction_count?: number;
  dislike_count?: number;
  reaction_user_ids?: string[];
  reaction_user_types?: { user_id: string; reaction_type: "like" | "dislike" }[];
  demo?: boolean;
};

export type SiteSettings = {
  bank_name: string;
  card_holder: string;
  card_number: string;
  iban: string;
  donation_message: string;
  music_url: string;
  music_title: string;
  music_enabled: boolean;
};

export type SupportRequest = {
  id: string;
  amount_toman: number;
  donor_name: string | null;
  message: string;
  transfer_reference: string;
  payment_status: "awaiting_transfer" | "under_review" | "confirmed" | "rejected";
  created_at: string;
  profiles?: Pick<MemberProfile, "display_name"> | null;
};
