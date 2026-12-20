// Unified matte editorial studio swatch mapping for voice actors
export const ACTOR_SWATCH: Record<string, { bg: string; text: string }> = {
  actor_hassan: { bg: 'bg-[#26313A]', text: 'text-[#DCE5EC]' },
  actor_amr: { bg: 'bg-[#2B2630]', text: 'text-[#E5DCEB]' },
  actor_mido: { bg: 'bg-[#463122]', text: 'text-[#F1DFCF]' },
  actor_sherif: { bg: 'bg-[#432524]', text: 'text-[#F2DADA]' },
  actor_tarek: { bg: 'bg-[#22342E]', text: 'text-[#D6E8E0]' },
  actor_khaled: { bg: 'bg-[#223438]', text: 'text-[#D5E9EE]' },
  actor_magdy: { bg: 'bg-[#363532]', text: 'text-[#E8E6E0]' },
  actor_youssef: { bg: 'bg-[#253332]', text: 'text-[#D6E8E6]' },
  actor_seif: { bg: 'bg-[#3E2422]', text: 'text-[#EED8D6]' },
  actor_kareem: { bg: 'bg-[#232F3F]', text: 'text-[#D4E2F3]' },
  actor_moataz: { bg: 'bg-[#31283B]', text: 'text-[#E4DCF0]' },

  actor_layla: { bg: 'bg-[#3B2A38]', text: 'text-[#EFE0EC]' },
  actor_dalia: { bg: 'bg-[#352635]', text: 'text-[#EADCE9]' },
  actor_sarah: { bg: 'bg-[#442930]', text: 'text-[#F2DEE3]' },
  actor_rania: { bg: 'bg-[#3E282A]', text: 'text-[#EEDCDD]' },
  actor_hoda: { bg: 'bg-[#4A2E22]', text: 'text-[#F5DFD4]' },
  actor_nour: { bg: 'bg-[#422D35]', text: 'text-[#F0DEE5]' },
  actor_menna: { bg: 'bg-[#453823]', text: 'text-[#F3E7D2]' },
  actor_salma: { bg: 'bg-[#23353D]', text: 'text-[#D4E7EE]' },
  actor_faten: { bg: 'bg-[#36293D]', text: 'text-[#E7DCF0]' },
};

export const getActorSwatch = (actorId: string) =>
  ACTOR_SWATCH[actorId] || { bg: 'bg-[#2D2C29]', text: 'text-[#ECEBE6]' };
