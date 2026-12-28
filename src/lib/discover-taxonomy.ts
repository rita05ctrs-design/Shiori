export type SituationGroupId =
  | "ALL"
  | "fantasy_time"
  | "survival_tension"
  | "romance_relations"
  | "drama_psyche"
  | "life_power";

export type ScenarioGroupId = "ALL" | "isekai" | "action" | "romance";

export interface TagOption {
  id: string; // Exact official AniList tag name (or virtual preset id)
  label: string; // Clean French display label
  hint?: string; // Optional vibe description
  group?: Exclude<SituationGroupId, "ALL"> | Exclude<ScenarioGroupId, "ALL">;
  /** Optional multi-filter bundle for Ambiance / Scenarios (combines official AniList genres & tags) */
  presetGenres?: string[];
  presetTags?: string[];
}

export const SCENARIO_GROUPS: { id: ScenarioGroupId; label: string }[] = [
  { id: "ALL", label: "Toutes" },
  { id: "isekai", label: "Isekai & Réincarnation" },
  { id: "action", label: "Action & Stratégie" },
  { id: "romance", label: "Romance & Relations" },
];

export const VIRTUAL_NOVEL_REINC_TAG = "Shiori:NovelReinc";

/**
 * Strict synopsis/title check for "Réincarné dans un roman".
 * Eliminates AniList `Isekai + Meta` false positives like "Reborn as a Vending Machine"
 * or "Uncle from Another World" that make meta jokes instead of actually placing
 * the protagonist inside a novel/book/story they read.
 */
export function matchesNovelReincarnation(media: {
  title?: { romaji?: string | null; english?: string | null } | null;
  description?: string | null;
  genres?: string[];
}): boolean {
  const titleText = `${media.title?.english ?? ""} ${media.title?.romaji ?? ""}`;
  const desc = (media.description ?? "")
    .replace(/<[^>]+>/g, " ")
    // "(Source: … Light Novel)" says where the text comes from, not what the story is
    .replace(/[([]\s*source\s*:[^)\]]*[)\]]?/gi, " ")
    // Same for "The novel series centers on…"; and a "comic relief" is no comic
    .replace(/\b(?:novels?|manga|manhwa|webtoon|comics?)\s+(?:series\s+)?(?:cent(?:er|re)s|follows|focuses|revolves|tells|begins|is\s+(?:set|about))\b|\bcomic[\s-]relief\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const combined = `${titleText} ${desc}`;

  // Hard reject obvious non-novel meta/object-reincarnation or pure portal-book summons
  if (/\b(vending\s+machine|uncle\s+from\s+another\s+world|isekai\s+ojisan|shield\s+hero|tate\s+no\s+yuusha)\b/i.test(titleText)) {
    return false;
  }

  const hasNovelSignal =
    /\b(web\s?novel|light\s?novel|novel(?:'s)?|storybook|fairy\s?tale|manhwa|webtoon|comic|manga|fiction(?:al)?|romance\s+fantasy|favorite\s+book|read\s+(?:a|the|his|her)\s+book|story\s+(?:she|he|they)\s+(?:read|wrote|loved|hated)|story(?:\s+she|\s+he)?\s+knew|original\s+story|original\s+work|favorite\s+story|author(?:'s)?)\b/i.test(
      combined
    );
  const hasEntrySignal =
    /\b(reincarnat\w*|reborn|transmigrat\w*|possess\w*|woke\s+up|wakes\s+up|awakens?|awoke|transported|pulled\s+into|sucked\s+into|inside\s+(?:the|a|his|her|their)|becomes?\s+reality|came?\s+to\s+life|trapped\s+in|find\s+h(?:er|im)self\s+(?:in|as)|end(?:s|ed)?\s+up\s+(?:in|as))\b/i.test(
      desc
    );

  return hasNovelSignal && hasEntrySignal;
}

export interface TagCategory {
  id:
    | "genres"
    | "scenarios"
    | "ambiance"
    | "situations"
    | "universes"
    | "themes"
    | "demographics";
  label: string;
  description: string;
  items: TagOption[];
}

export const SITUATION_GROUPS: { id: SituationGroupId; label: string }[] = [
  { id: "ALL", label: "Toutes" },
  { id: "fantasy_time", label: "Fantastique & Temps" },
  { id: "survival_tension", label: "Survie & Tension" },
  { id: "romance_relations", label: "Relations & Romance" },
  { id: "drama_psyche", label: "Drame & Destin" },
  { id: "life_power", label: "Vie, Voyage & Pouvoir" },
];

export const GENRE_OPTIONS: TagOption[] = [
  { id: "Action", label: "Action" },
  { id: "Adventure", label: "Aventure" },
  { id: "Comedy", label: "Comédie" },
  { id: "Drama", label: "Drame" },
  { id: "Ecchi", label: "Ecchi" },
  { id: "Fantasy", label: "Fantastique" },
  { id: "Horror", label: "Horreur" },
  { id: "Mahou Shoujo", label: "Magical Girl" },
  { id: "Mecha", label: "Mecha" },
  { id: "Music", label: "Musique" },
  { id: "Mystery", label: "Mystère" },
  { id: "Psychological", label: "Psychologique" },
  { id: "Romance", label: "Romance" },
  { id: "Sci-Fi", label: "Sci-Fi" },
  { id: "Slice of Life", label: "Tranche de vie" },
  { id: "Sports", label: "Sport" },
  { id: "Supernatural", label: "Surnaturel" },
  { id: "Thriller", label: "Thriller" },
];

export const AMBIANCE_OPTIONS: TagOption[] = [
  {
    id: "vibe_flirt",
    label: "Flirt & Taquineries",
    hint: "Flirt à gogo, jeux de séduction & alchimie complice",
    presetGenres: ["Romance", "Comedy"],
    presetTags: ["Heterosexual"],
  },
  {
    id: "vibe_flirt_spicy",
    label: "Séduction & Tension",
    hint: "Flirt assumé, rapprochements & tension électrique",
    presetGenres: ["Romance", "Ecchi"],
    presetTags: [],
  },
  {
    id: "vibe_gyaru_tease",
    label: "Taquineries & Gyaru",
    hint: "Personnages taquins, charme solaire & dynamique joueuse",
    presetGenres: ["Romance"],
    presetTags: ["Gyaru"],
  },
  {
    id: "vibe_sweet_romance",
    label: "Romance douce & Papillons",
    hint: "Tendresse, premiers émois & moments réconfortants",
    presetGenres: ["Romance", "Slice of Life"],
    presetTags: [],
  },
  {
    id: "vibe_cozy_chill",
    label: "Cozy & Apaisant",
    hint: "Ambiance zen, calme et sans stress pour décompresser",
    presetGenres: [],
    presetTags: ["Iyashikei"],
  },
  {
    id: "vibe_feel_good",
    label: "Chaleureux & Feel-Good",
    hint: "Liens sincères, famille de cœur & bonne humeur",
    presetGenres: [],
    presetTags: ["Found Family"],
  },
  {
    id: "vibe_cute_sol",
    label: "Mignon & Léger",
    hint: "Quotidien joyeux, doux et plein de charme",
    presetGenres: [],
    presetTags: ["Cute Girls Doing Cute Things"],
  },
  {
    id: "vibe_hilarious",
    label: "Humour déjanté",
    hint: "Gags explosifs, situations improbables & fous rires",
    presetGenres: ["Comedy"],
    presetTags: ["Slapstick"],
  },
  {
    id: "vibe_absurd",
    label: "Absurde & Décalé",
    hint: "Humour barré, imprévisible et hors normes",
    presetGenres: [],
    presetTags: ["Surreal Comedy"],
  },
  {
    id: "vibe_parody",
    label: "Parodie & Second degré",
    hint: "Clins d'œil méta, satire et autodérision",
    presetGenres: [],
    presetTags: ["Parody"],
  },
  {
    id: "vibe_emotional",
    label: "Émouvant & Larmes",
    hint: "Émotions intenses et récits bouleversants",
    presetGenres: ["Drama"],
    presetTags: ["Tragedy"],
  },
  {
    id: "vibe_poetic",
    label: "Poétique & Contemplatif",
    hint: "Atmosphère mélancolique, profonde et réflexive",
    presetGenres: [],
    presetTags: ["Philosophy"],
  },
  {
    id: "vibe_nostalgic",
    label: "Nostalgique & Initiatique",
    hint: "Souvenirs de jeunesse & passage à l'âge adulte",
    presetGenres: [],
    presetTags: ["Coming of Age"],
  },
  {
    id: "vibe_suspense",
    label: "Tension & Paranoïa",
    hint: "Suspense haletant, complots et retournements",
    presetGenres: ["Thriller"],
    presetTags: ["Conspiracy"],
  },
  {
    id: "vibe_noir",
    label: "Noir & Mystérieux",
    hint: "Atmosphère crépusculaire, ombres et mystères",
    presetGenres: [],
    presetTags: ["Noir"],
  },
  {
    id: "vibe_dark_brutal",
    label: "Sombre & Viscéral",
    hint: "Ton cru, mature et sans concession",
    presetGenres: [],
    presetTags: ["Gore"],
  },
  {
    id: "vibe_horror_cosmic",
    label: "Angoissant & Oppressant",
    hint: "Frissons, inconnu et malaise psychologique",
    presetGenres: ["Horror"],
    presetTags: ["Cosmic Horror"],
  },
  {
    id: "vibe_epic_hype",
    label: "Épique & Adrénaline",
    hint: "Montée d'adrénaline, frissons & combats grandioses",
    presetGenres: ["Action"],
    presetTags: ["Super Power"],
  },
];

export const SITUATION_TAGS: TagOption[] = [
  // Fantastique & Temps (14)
  { id: "Isekai", label: "Isekai (Autre monde)", group: "fantasy_time" },
  { id: "Reincarnation", label: "Réincarnation", group: "fantasy_time" },
  { id: "Reverse Isekai", label: "Isekai inversé", group: "fantasy_time" },
  { id: "Time Loop", label: "Boucle temporelle", group: "fantasy_time" },
  { id: "Time Manipulation", label: "Manipulation du temps", group: "fantasy_time" },
  { id: "Time Skip", label: "Ellipse temporelle", group: "fantasy_time" },
  { id: "Body Swapping", label: "Échange de corps", group: "fantasy_time" },
  { id: "Age Regression", label: "Rajeunissement", group: "fantasy_time" },
  { id: "Gender Bending", label: "Changement de genre", group: "fantasy_time" },
  { id: "Shapeshifting", label: "Métamorphose", group: "fantasy_time" },
  { id: "Curses", label: "Malédiction", group: "fantasy_time" },
  { id: "Prophecy", label: "Prophétie", group: "fantasy_time" },
  { id: "Cultivation", label: "Cultivation / Ascension", group: "fantasy_time" },
  { id: "Lost Civilization", label: "Civilisation perdue", group: "fantasy_time" },

  // Survie & Tension (15)
  { id: "Survival", label: "Survie", group: "survival_tension" },
  { id: "Battle Royale", label: "Battle Royale", group: "survival_tension" },
  { id: "Death Game", label: "Jeu mortel", group: "survival_tension" },
  { id: "Revenge", label: "Vengeance", group: "survival_tension" },
  { id: "Fugitive", label: "Fugitif / Cavale", group: "survival_tension" },
  { id: "Rescue", label: "Mission de sauvetage", group: "survival_tension" },
  { id: "Proxy Battle", label: "Combat par procuration", group: "survival_tension" },
  { id: "Conspiracy", label: "Complot", group: "survival_tension" },
  { id: "Espionage", label: "Espionnage", group: "survival_tension" },
  { id: "Blackmail", label: "Chantage", group: "survival_tension" },
  { id: "Brainwashing", label: "Lavage de cerveau", group: "survival_tension" },
  { id: "Human Experimentation", label: "Expérimentation humaine", group: "survival_tension" },
  { id: "Natural Disaster", label: "Catastrophe naturelle", group: "survival_tension" },
  { id: "Pandemic", label: "Pandémie / Épidémie", group: "survival_tension" },
  { id: "Terrorism", label: "Terrorisme / Crise", group: "survival_tension" },

  // Relations & Romance (30 — official verified AniList tags)
  { id: "Love Triangle", label: "Triangle amoureux", group: "romance_relations" },
  { id: "Unrequited Love", label: "Amour non partagé", group: "romance_relations" },
  { id: "Fake Relationship", label: "Fausse relation", group: "romance_relations" },
  { id: "Arranged Marriage", label: "Mariage arrangé", group: "romance_relations" },
  { id: "Marriage", label: "Mariage / Vie de couple", group: "romance_relations" },
  { id: "Cohabitation", label: "Cohabitation", group: "romance_relations" },
  { id: "Matchmaking", label: "Entremetteur", group: "romance_relations" },
  { id: "Age Gap", label: "Écart d'âge", group: "romance_relations" },
  { id: "Interspecies", label: "Romance inter-espèces", group: "romance_relations" },
  { id: "Heterosexual", label: "Couple homme / femme", group: "romance_relations" },
  { id: "Tsundere", label: "Tsundere (Froid puis tendre)", group: "romance_relations" },
  { id: "Yandere", label: "Yandere (Amour obsessionnel)", group: "romance_relations" },
  { id: "Kuudere", label: "Kuudere (Calme & réservé)", group: "romance_relations" },
  { id: "Gyaru", label: "Romance avec Gyaru", group: "romance_relations" },
  { id: "Tomboy", label: "Garçon manqué", group: "romance_relations" },
  { id: "Ojou-sama", label: "Héritière / Ojou-sama", group: "romance_relations" },
  { id: "Office Lady", label: "Romance au bureau", group: "romance_relations" },
  { id: "Maids", label: "Maid / Domestique", group: "romance_relations" },
  { id: "Butler", label: "Majordome", group: "romance_relations" },
  { id: "Crossdressing", label: "Travestissement / Quiproquo", group: "romance_relations" },
  { id: "Female Harem", label: "Harem féminin", group: "romance_relations" },
  { id: "Male Harem", label: "Harem masculin", group: "romance_relations" },
  { id: "Mixed Gender Harem", label: "Harem mixte", group: "romance_relations" },
  { id: "Cheating", label: "Infidélité / Tromperie", group: "romance_relations" },
  { id: "Polyamorous", label: "Polyamour", group: "romance_relations" },
  { id: "Teens' Love", label: "Romance passionnée", group: "romance_relations" },
  { id: "Monster Girl", label: "Romance Monster Girl", group: "romance_relations" },
  { id: "Succubus", label: "Succube & séduction", group: "romance_relations" },
  { id: "Boys' Love", label: "Boys' Love (BL)", group: "romance_relations" },
  { id: "Yuri", label: "Girls' Love (Yuri)", group: "romance_relations" },

  // Drame & Destin (12)
  { id: "Amnesia", label: "Amnésie", group: "drama_psyche" },
  { id: "Memory Manipulation", label: "Mémoire altérée", group: "drama_psyche" },
  { id: "Dissociative Identities", label: "Double personnalité", group: "drama_psyche" },
  { id: "Exiled", label: "Exilé / Banni", group: "drama_psyche" },
  { id: "Orphan", label: "Orphelin", group: "drama_psyche" },
  { id: "Tragedy", label: "Tragédie", group: "drama_psyche" },
  { id: "Bullying", label: "Harcèlement", group: "drama_psyche" },
  { id: "Class Struggle", label: "Lutte des classes", group: "drama_psyche" },
  { id: "Rehabilitation", label: "Rédemption / Reconstruction", group: "drama_psyche" },
  { id: "Slavery", label: "Esclavage", group: "drama_psyche" },
  { id: "Poverty", label: "Pauvreté", group: "drama_psyche" },
  { id: "Homeless", label: "Sans-abri / Errance", group: "drama_psyche" },

  // Vie, Voyage & Pouvoir (10)
  { id: "Coming of Age", label: "Passage à l'âge adulte", group: "life_power" },
  { id: "Found Family", label: "Famille de cœur", group: "life_power" },
  { id: "Adoption", label: "Adoption", group: "life_power" },
  { id: "Family Life", label: "Vie de famille", group: "life_power" },
  { id: "Parenthood", label: "Parentalité", group: "life_power" },
  { id: "Travel", label: "Voyage / Road trip", group: "life_power" },
  { id: "Kingdom Management", label: "Gestion de royaume", group: "life_power" },
  { id: "Royal Affairs", label: "Intrigues royales", group: "life_power" },
  { id: "Language Barrier", label: "Barrière de la langue", group: "life_power" },
  { id: "Hikikomori", label: "Hikikomori / Isolement", group: "life_power" },
];

export const UNIVERSE_TAGS: TagOption[] = [
  { id: "School", label: "Lycée / École" },
  { id: "Boarding School", label: "Internat" },
  { id: "College", label: "Université" },
  { id: "Work", label: "Monde du travail" },
  { id: "Office", label: "Bureau / Entreprise" },
  { id: "Dungeon", label: "Donjon" },
  { id: "Cyberpunk", label: "Cyberpunk" },
  { id: "Steampunk", label: "Steampunk" },
  { id: "Post-Apocalyptic", label: "Post-apocalyptique" },
  { id: "Dystopian", label: "Dystopie" },
  { id: "Space", label: "Espace" },
  { id: "Historical", label: "Historique" },
  { id: "Medieval", label: "Médiéval" },
  { id: "Ancient China", label: "Chine ancienne" },
  { id: "Urban Fantasy", label: "Fantasy urbaine" },
  { id: "Virtual World", label: "Monde virtuel" },
  { id: "Prison", label: "Prison" },
  { id: "Military", label: "Militaire" },
  { id: "War", label: "Guerre" },
  { id: "Politics", label: "Politique" },
  { id: "Mythology", label: "Mythologie" },
  { id: "Rural", label: "Campagne / Rural" },
  { id: "Wilderness", label: "Nature sauvage" },
  { id: "Camping", label: "Camping / Plein air" },
];

export const THEME_TAGS: TagOption[] = [
  { id: "Anti-Hero", label: "Anti-héros" },
  { id: "Villainess", label: "Villainess" },
  { id: "Super Power", label: "Super-pouvoirs" },
  { id: "Magic", label: "Magie" },
  { id: "Alchemy", label: "Alchimie" },
  { id: "Martial Arts", label: "Arts martiaux" },
  { id: "Swordplay", label: "Combat à l'épée" },
  { id: "Samurai", label: "Samouraï" },
  { id: "Ninja", label: "Ninja" },
  { id: "Pirates", label: "Pirates" },
  { id: "Vikings", label: "Vikings" },
  { id: "Demons", label: "Démons" },
  { id: "Vampire", label: "Vampires" },
  { id: "Zombie", label: "Zombies" },
  { id: "Dragons", label: "Dragons" },
  { id: "Detective", label: "Enquête / Détective" },
  { id: "Assassins", label: "Assassins" },
  { id: "Mafia", label: "Mafia" },
  { id: "Yakuza", label: "Yakuza" },
  { id: "Crime", label: "Crime" },
  { id: "Gambling", label: "Jeux d'argent" },
  { id: "Video Games", label: "Jeux vidéo" },
  { id: "Iyashikei", label: "Apaisant (Iyashikei)" },
  { id: "Parody", label: "Parodie" },
  { id: "Philosophy", label: "Philosophie" },
  { id: "Gore", label: "Sombre / Gore" },
  { id: "Food", label: "Gastronomie" },
  { id: "Band", label: "Groupe musical" },
  { id: "Idol", label: "Idols" },
  { id: "Delinquents", label: "Délinquants" },
];

export const DEMOGRAPHIC_TAGS: TagOption[] = [
  { id: "Shounen", label: "Shōnen" },
  { id: "Seinen", label: "Seinen" },
  { id: "Shoujo", label: "Shōjo" },
  { id: "Josei", label: "Josei" },
  { id: "Kids", label: "Kodomo / Jeunesse" },
  { id: "Yuri", label: "Yuri (Girls' Love)" },
  { id: "Boys' Love", label: "Boys' Love (BL)" },
];

export const SCENARIO_PRESETS: TagOption[] = [
  // Isekai & Réincarnation (15)
  {
    id: "sc_isekai_novel",
    label: "Réincarné dans un roman",
    hint: "Héros réincarné dans un roman, livre ou récit lu (sans blagues méta type Distributeur automatique)",
    group: "isekai",
    presetGenres: [],
    presetTags: [VIRTUAL_NOVEL_REINC_TAG],
  },
  {
    id: "sc_isekai_game",
    label: "Réincarné dans un jeu vidéo",
    hint: "Héros réincarné ou envoyé dans un jeu vidéo qu'il connaît",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Video Games"],
  },
  {
    id: "sc_isekai_villainess",
    label: "Réincarné en méchant(e) / otome",
    hint: "Se réveille dans le corps de la méchante ou d'un figurant d'un jeu otome / roman",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Villainess"],
  },
  {
    id: "sc_trapped_vr",
    label: "Piégé dans un jeu vidéo (VR)",
    hint: "Enfermé dans un MMORPG ou un monde virtuel",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Virtual World", "Video Games"],
  },
  {
    id: "sc_vr_survival",
    label: "Survie mortelle dans un jeu virtuel",
    hint: "Mort dans le jeu = mort pour de vrai",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Virtual World", "Survival"],
  },
  {
    id: "sc_dungeon_system",
    label: "Donjons & système de niveaux (RPG)",
    hint: "Quêtes, niveaux, rangs S et compétences à la Solo Leveling",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Dungeon", "Video Games"],
  },
  {
    id: "sc_isekai_kingdom",
    label: "Réincarné pour bâtir un royaume",
    hint: "Stratégie, politique, économie et construction d'empire",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Kingdom Management"],
  },
  {
    id: "sc_isekai_revenge",
    label: "Isekai & vengeance après trahison",
    hint: "Invoqué, trahi ou rejeté, puis revient plus fort pour se venger",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Revenge"],
  },
  {
    id: "sc_isekai_antihero",
    label: "Isekai avec anti-héros calculateur",
    hint: "Protagoniste impitoyable, rusé ou qui joue le rôle du vilain",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Anti-Hero"],
  },
  {
    id: "sc_isekai_slowlife",
    label: "Isekai tranquille / Slow Life",
    hint: "Nouvelle vie paisible, cuisine ou boutique sans pression",
    group: "isekai",
    presetGenres: ["Slice of Life"],
    presetTags: ["Isekai"],
  },
  {
    id: "sc_isekai_food",
    label: "Isekai cuisine & commerce",
    hint: "Cuisiner, tenir une taverne ou vendre des objets dans un autre monde",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Food"],
  },
  {
    id: "sc_isekai_genderbend",
    label: "Réincarné dans l'autre sexe",
    hint: "Nouvelle vie dans un autre monde en changeant de sexe",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Gender Bending"],
  },
  {
    id: "sc_reverse_isekai",
    label: "Héros de fantasy dans notre monde",
    hint: "Rois démons, guerriers ou mages débarqués dans le monde moderne",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Reverse Isekai"],
  },
  {
    id: "sc_isekai_parody",
    label: "Isekai parodique & méta",
    hint: "Humour et clins d'œil sur les clichés isekai (ex. Uncle from Another World)",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Isekai", "Meta"],
  },
  {
    id: "sc_reinc_revenge",
    label: "Seconde vie pour se venger",
    hint: "Revient à la vie pour régler ses comptes",
    group: "isekai",
    presetGenres: [],
    presetTags: ["Reincarnation", "Revenge"],
  },

  // Action, Tension & Stratégie (11)
  {
    id: "sc_exiled_revenge",
    label: "Banni / Exilé qui prend sa revanche",
    hint: "Chassé de son groupe ou de son clan puis revient tout écraser",
    group: "action",
    presetGenres: [],
    presetTags: ["Exiled", "Revenge"],
  },
  {
    id: "sc_time_loop_drama",
    label: "Boucle temporelle pour sauver un proche",
    hint: "Revit sans cesse la même journée pour changer le destin",
    group: "action",
    presetGenres: ["Drama"],
    presetTags: ["Time Loop"],
  },
  {
    id: "sc_death_game_psych",
    label: "Jeu mortel & stratégie mentale",
    hint: "Pièges, bluffs, règles cruelles et survie psychologique",
    group: "action",
    presetGenres: ["Psychological"],
    presetTags: ["Death Game"],
  },
  {
    id: "sc_mindgame_conspiracy",
    label: "Génie manipulateur & complots",
    hint: "Duels d'intelligence, machinations et coups d'avance",
    group: "action",
    presetGenres: ["Psychological"],
    presetTags: ["Conspiracy"],
  },
  {
    id: "sc_magic_academy",
    label: "Académie de magie & duels",
    hint: "École de sorciers, tournois et élèves surpuissants",
    group: "action",
    presetGenres: ["Fantasy"],
    presetTags: ["School", "Magic"],
  },
  {
    id: "sc_cultivation_martial",
    label: "Cultivation & arts martiaux (Murim)",
    hint: "Sectes, énergie interne, arts martiaux et ascension",
    group: "action",
    presetGenres: [],
    presetTags: ["Cultivation", "Martial Arts"],
  },
  {
    id: "sc_martial_tournament",
    label: "Tournoi & arts martiaux",
    hint: "Affrontements de combattants, entraînement et dépassement de soi",
    group: "action",
    presetGenres: ["Action"],
    presetTags: ["Martial Arts"],
  },
  {
    id: "sc_assassin_spy",
    label: "Assassin / espion double vie",
    hint: "Missions secrètes, infiltrations et identité cachée",
    group: "action",
    presetGenres: ["Action"],
    presetTags: ["Espionage"],
  },
  {
    id: "sc_mafia_clans",
    label: "Mafia, gangs & guerre de clans",
    hint: "Pègre, loyauté, trahisons et combats urbains",
    group: "action",
    presetGenres: ["Action"],
    presetTags: ["Mafia"],
  },
  {
    id: "sc_post_apoc_survival",
    label: "Survie post-apocalyptique",
    hint: "Monde en ruines, pénurie et lutte pour rester en vie",
    group: "action",
    presetGenres: [],
    presetTags: ["Post-Apocalyptic", "Survival"],
  },
  {
    id: "sc_detective_mystery",
    label: "Enquêtes & meurtres mystérieux",
    hint: "Indices, déductions et affaires criminelles complexes",
    group: "action",
    presetGenres: ["Mystery"],
    presetTags: ["Detective"],
  },

  // Romance & Relations (10)
  {
    id: "sc_fake_couple",
    label: "Fausse relation qui devient réelle",
    hint: "Semblant d'être en couple puis vrais sentiments",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Fake Relationship"],
  },
  {
    id: "sc_arranged_marriage",
    label: "Mariage arrangé qui tourne à l'amour",
    hint: "Liés par contrat ou par famille avant de tomber amoureux",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Arranged Marriage"],
  },
  {
    id: "sc_cohab_romance",
    label: "Obligés de vivre sous le même toit",
    hint: "Colocation forcée, quiproquos et rapprochements",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Cohabitation"],
  },
  {
    id: "sc_office_romance",
    label: "Romance adulte au bureau",
    hint: "Collègues, vie professionnelle et relation mature",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Office"],
  },
  {
    id: "sc_body_swap_rom",
    label: "Échange de corps",
    hint: "Deux personnes se réveillent dans le corps l'une de l'autre",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Body Swapping"],
  },
  {
    id: "sc_love_triangle",
    label: "Triangle amoureux intense",
    hint: "Dilemmes sentimentaux, rivalité et choix difficile",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Love Triangle"],
  },
  {
    id: "sc_tsundere_rom",
    label: "Tsundere (froid(e) puis amoureux/se)",
    hint: "Caractère piquant au début avant de s'ouvrir tendrement",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Tsundere"],
  },
  {
    id: "sc_yandere_rom",
    label: "Amour obsessionnel (Yandere)",
    hint: "Passion dévorante, jalousie extrême et tension sombre",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Yandere"],
  },
  {
    id: "sc_reverse_harem",
    label: "Harem inversé (une fille, plusieurs gars)",
    hint: "Une héroïne entourée de plusieurs prétendants",
    group: "romance",
    presetGenres: ["Romance"],
    presetTags: ["Male Harem"],
  },
  {
    id: "sc_family_adoption",
    label: "Famille recomposée / adoption émouvante",
    hint: "Liens familiaux choisis, tendresse et chaleur humaine",
    group: "romance",
    presetGenres: [],
    presetTags: ["Adoption", "Family Life"],
  },
];

export const FILTER_CATEGORIES: TagCategory[] = [
  {
    id: "genres",
    label: "Genres",
    description: "Cumule plusieurs genres pour affiner exactement le ton recherché.",
    items: GENRE_OPTIONS,
  },
  {
    id: "scenarios",
    label: "Scénarios précis",
    description:
      "Des envies très précises en 1 clic : réincarné dans un jeu vidéo, réincarné dans un roman, méchant(e) d'otome, piégé en VR, banni qui se venge, fausse relation...",
    items: SCENARIO_PRESETS,
  },
  {
    id: "ambiance",
    label: "Ambiance",
    description:
      "Filtre par atmosphère ressentie : flirt à gogo, séduction, cosy apaisant, humour déjanté, tension sombre, émotions...",
    items: AMBIANCE_OPTIONS,
  },
  {
    id: "situations",
    label: "Situations",
    description:
      "81 situations & scénarios : isekai, boucles temporelles, jeu mortel, romance, tsundere, fausse relation, gestion de royaume...",
    items: SITUATION_TAGS,
  },
  {
    id: "universes",
    label: "Univers & Lieux",
    description: "Lycée, internat, cyberpunk, médiéval, Chine ancienne, donjon, espace, prison...",
    items: UNIVERSE_TAGS,
  },
  {
    id: "themes",
    label: "Thèmes & Styles",
    description: "Anti-héros, samouraïs, pirates, dragons, zombies, magie, enquête, mafia, iyashikei...",
    items: THEME_TAGS,
  },
  {
    id: "demographics",
    label: "Public",
    description: "Shōnen, Seinen, Shōjo, Josei et lignes éditoriales.",
    items: DEMOGRAPHIC_TAGS,
  },
];

export type MoodIconKey =
  | "swords"
  | "skull"
  | "sparkles"
  | "brain"
  | "heart"
  | "droplet"
  | "laugh"
  | "coffee"
  | "moon"
  | "flame"
  | "compass"
  | "cpu"
  | "trophy"
  | "search";

export interface MoodPreset {
  id: string;
  label: string;
  subtitle: string;
  icon: MoodIconKey;
  accentHex: string;
  image: string;
  genres: string[];
  tags: string[];
  minScore?: string;
  sort?: string;
}

export const MOOD_PRESETS: MoodPreset[] = [
  // Top 8 — immédiatement visibles en un coup d'œil (grille 4×2)
  {
    id: "shonen-action",
    label: "Shōnen & Combats",
    subtitle: "Pouvoirs, rivalités & batailles mythiques",
    icon: "swords",
    accentHex: "#E5484D",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/113415-jQBSkxWAAk83.jpg",
    genres: ["Action"],
    tags: ["Shounen", "Super Power"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "dark-fantasy",
    label: "Dark Fantasy",
    subtitle: "Démons, tension sombre & univers cruels",
    icon: "skull",
    accentHex: "#F43F5E",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/127230-o8IRwCGVr9KW.jpg",
    genres: ["Fantasy"],
    tags: ["Demons", "Gore"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "isekai-magic",
    label: "Isekai & Autre monde",
    subtitle: "Réincarnation, magie & nouvelle vie",
    icon: "sparkles",
    accentHex: "#8B5CF6",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/21355-f9SjOfEJMk5P.jpg",
    genres: ["Fantasy"],
    tags: ["Isekai"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "mindgames-thriller",
    label: "Mindgames & Thriller",
    subtitle: "Manipulation, génies & plot twists",
    icon: "brain",
    accentHex: "#6366F1",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/1535.jpg",
    genres: ["Psychological", "Thriller"],
    tags: [],
    sort: "POPULARITY_DESC",
  },
  {
    id: "romance-comedy",
    label: "Romance & Comédie",
    subtitle: "Coups de foudre, humour & alchimie",
    icon: "heart",
    accentHex: "#EC4899",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/101921-GgvvFhlNhzlF.jpg",
    genres: ["Romance", "Comedy"],
    tags: ["School"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "emotions-tears",
    label: "Émotions & Larmes",
    subtitle: "Récits bouleversants qui marquent à vie",
    icon: "droplet",
    accentHex: "#38BDF8",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/21827-ROucgYiiiSpR.jpg",
    genres: ["Drama", "Romance"],
    tags: ["Tragedy"],
    minScore: "75",
    sort: "POPULARITY_DESC",
  },
  {
    id: "cyberpunk-scifi",
    label: "Cyberpunk & Sci-Fi",
    subtitle: "Néons, dystopies & futurs vertigineux",
    icon: "cpu",
    accentHex: "#06B6D4",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/120377-c15oLS8CA31s.jpg",
    genres: ["Sci-Fi"],
    tags: ["Cyberpunk"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "adventure-epic",
    label: "Grande Aventure",
    subtitle: "Voyages épiques, quêtes & compagnons",
    icon: "compass",
    accentHex: "#10B981",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg",
    genres: ["Adventure", "Fantasy"],
    tags: ["Travel"],
    sort: "POPULARITY_DESC",
  },

  // 6 autres envies dépliables en 1 clic
  {
    id: "seinen-mature",
    label: "Seinen mature",
    subtitle: "Histoires adultes, profondes & intenses",
    icon: "moon",
    accentHex: "#94A3B8",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/101348-pivKKffCAwAY.jpg",
    genres: ["Drama"],
    tags: ["Seinen"],
    minScore: "75",
    sort: "POPULARITY_DESC",
  },
  {
    id: "death-game",
    label: "Jeu mortel & Survie",
    subtitle: "Enjeux vitaux, pièges & paranoïa",
    icon: "flame",
    accentHex: "#F97316",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/20931-xDhiTPZmtS3u.jpg",
    genres: ["Psychological"],
    tags: ["Death Game"],
    sort: "POPULARITY_DESC",
  },
  {
    id: "chill-cozy",
    label: "Chill & Réconfortant",
    subtitle: "Douceur & apaisement pour décompresser",
    icon: "coffee",
    accentHex: "#34D399",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/98444-FpH9lzLiafe9.jpg",
    genres: ["Slice of Life"],
    tags: ["Iyashikei"],
    sort: "SCORE_DESC",
  },
  {
    id: "pure-comedy",
    label: "Rire & Bonne humeur",
    subtitle: "Humour décalé & moments feel-good",
    icon: "laugh",
    accentHex: "#F59E0B",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/140960-Z7xSvkRxHKfj.jpg",
    genres: ["Comedy", "Slice of Life"],
    tags: [],
    minScore: "75",
    sort: "POPULARITY_DESC",
  },
  {
    id: "sport-hype",
    label: "Sport & Adrénaline",
    subtitle: "Matchs électriques & esprit d'équipe",
    icon: "trophy",
    accentHex: "#EAB308",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/20464-PpYjO9cPN1gs.jpg",
    genres: ["Sports"],
    tags: [],
    sort: "POPULARITY_DESC",
  },
  {
    id: "mystery-detective",
    label: "Enquête & Mystère",
    subtitle: "Indices, complots & affaires secrètes",
    icon: "search",
    accentHex: "#A855F7",
    image: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/161645-oqzTZYIvviWI.jpg",
    genres: ["Mystery"],
    tags: ["Detective"],
    sort: "POPULARITY_DESC",
  },
];

const ALL_TAG_LABELS = new Map<string, string>(
  [
    { id: VIRTUAL_NOVEL_REINC_TAG, label: "Réincarné dans un roman" },
    ...GENRE_OPTIONS,
    ...SCENARIO_PRESETS,
    ...AMBIANCE_OPTIONS,
    ...SITUATION_TAGS,
    ...UNIVERSE_TAGS,
    ...THEME_TAGS,
    ...DEMOGRAPHIC_TAGS,
  ].map((o) => [o.id, o.label])
);

export function getTaxonomyLabel(id: string): string {
  return ALL_TAG_LABELS.get(id) ?? id;
}

/** These go along with any genre without making it a different kind of story. */
const COMPANION_GENRES = ["Comedy", "Drama", "Slice of Life"];
/** Almost never found alone: each of these accepts the others. */
const DARK_GENRES = ["Horror", "Mystery", "Psychological", "Supernatural", "Thriller"];

/** Genres that a title centered on this one must not have. */
export function otherMainGenres(genre: string): string[] {
  const allowed = [genre, ...COMPANION_GENRES, ...(DARK_GENRES.includes(genre) ? DARK_GENRES : [])];
  return GENRE_OPTIONS.map((g) => g.id).filter((id) => !allowed.includes(id));
}
