// AniList theme names: "English|fr|es|de|it|pt|ja". An empty cell keeps the AniList name.
const LANGS = ["fr", "es", "de", "it", "pt", "ja"];

const ROWS = `
4-koma||||||4コマ
Achromatic|Noir et blanc|Blanco y negro|Schwarz-Weiß|Bianco e nero|Preto e branco|モノクロ
Achronological Order|Récit non chronologique|Orden no cronológico|Nicht chronologisch|Ordine non cronologico|Ordem não cronológica|時系列シャッフル
Acrobatics|Acrobaties|Acrobacias|Akrobatik|Acrobazie|Acrobacias|アクロバット
Acting|Théâtre et cinéma|Actuación|Schauspiel|Recitazione|Atuação|演技
Adoption||Adopción||Adozione|Adoção|養子
Advertisement|Publicité|Publicidad|Werbung|Pubblicità|Publicidade|広告
Afterlife|Au-delà|Más allá|Jenseits|Aldilà|Além|死後の世界
Age Gap|Différence d'âge|Diferencia de edad|Altersunterschied|Differenza d'età|Diferença de idade|年の差
Age Regression|Rajeunissement|Rejuvenecimiento|Verjüngung|Ringiovanimento|Rejuvenescimento|若返り
Agender|Agenre|Agénero||Agenere|Agênero|アジェンダー
Agriculture||Agricultura|Landwirtschaft|Agricoltura|Agricultura|農業
Airsoft||||||サバイバルゲーム
Alchemy|Alchimie|Alquimia|Alchemie|Alchimia|Alquimia|錬金術
Aliens|Extraterrestres|Extraterrestres|Außerirdische|Alieni|Alienígenas|宇宙人
Alternate Universe|Univers parallèle|Universo alternativo|Paralleluniversum|Universo alternativo|Universo alternativo|パラレルワールド
American Football|Football américain|Fútbol americano||Football americano|Futebol americano|アメフト
Amnesia|Amnésie||Amnesie|Amnesia|Amnésia|記憶喪失
Anachronism|Anachronisme|Anacronismo|Anachronismus|Anacronismo|Anacronismo|時代錯誤
Ancient China|Chine ancienne|China antigua|Altes China|Antica Cina|China antiga|古代中国
Angels|Anges|Ángeles|Engel|Angeli|Anjos|天使
Animals|Animaux|Animales|Tiere|Animali|Animais|動物
Anthology|Anthologie|Antología|Anthologie|Antologia|Antologia|オムニバス
Anthropomorphism|Anthropomorphisme|Antropomorfismo|Anthropomorphismus|Antropomorfismo|Antropomorfismo|擬人化
Anti-Hero|Antihéros|Antihéroe|Antiheld|Antieroe|Anti-herói|アンチヒーロー
Archery|Tir à l'arc|Tiro con arco|Bogenschießen|Tiro con l'arco|Arco e flecha|弓道
Aromantic|Aromantique|Arromántico|Aromantisch|Aromantico|Arromântico|アロマンティック
Arranged Marriage|Mariage arrangé|Matrimonio concertado|Arrangierte Ehe|Matrimonio combinato|Casamento arranjado|政略結婚
Artificial Intelligence|Intelligence artificielle|Inteligencia artificial|Künstliche Intelligenz|Intelligenza artificiale|Inteligência artificial|人工知能
Asexual|Asexuel|Asexual|Asexuell|Asessuale|Assexual|アセクシュアル
Assassins||Asesinos|Attentäter|Assassini|Assassinos|暗殺者
Astronomy|Astronomie|Astronomía|Astronomie|Astronomia|Astronomia|天文学
Athletics|Athlétisme|Atletismo|Leichtathletik|Atletica|Atletismo|陸上競技
Augmented Reality|Réalité augmentée|Realidad aumentada|Erweiterte Realität|Realtà aumentata|Realidade aumentada|拡張現実
Autobiographical|Autobiographique|Autobiográfico|Autobiografisch|Autobiografico|Autobiográfico|自伝
Aviation||Aviación|Luftfahrt|Aviazione|Aviação|航空
Badminton||Bádminton||||バドミントン
Ballet|||Ballett|Balletto|Balé|バレエ
Band|Groupe de musique|Banda de música||Gruppo musicale|Banda|バンド
Bar||||||バー
Baseball||Béisbol|||Beisebol|野球
Basketball|Basket|Baloncesto||Basket|Basquete|バスケットボール
Battle Royale||||||バトルロワイアル
Biographical|Biographique|Biográfico|Biografisch|Biografico|Biográfico|伝記
Bisexual|Bisexuel|Bisexual|Bisexuell|Bisessuale|Bissexual|バイセクシュアル
Blackmail|Chantage|Chantaje|Erpressung|Ricatto|Chantagem|脅迫
Board Game|Jeu de société|Juego de mesa|Brettspiel|Gioco da tavolo|Jogo de tabuleiro|ボードゲーム
Boarding School|Internat|Internado|Internat|Collegio|Internato|寄宿学校
Body Horror|Horreur corporelle|Horror corporal|||Horror corporal|ボディホラー
Body Image|Image du corps|Imagen corporal|Körperbild|Immagine corporea|Imagem corporal|ボディイメージ
Body Swapping|Échange de corps|Intercambio de cuerpos|Körpertausch|Scambio di corpi|Troca de corpos|入れ替わり
Bowling||Bolos|||Boliche|ボウリング
Boxing|Boxe|Boxeo|Boxen|Boxe|Boxe|ボクシング
Boys' Love||||||ボーイズラブ
Brainwashing|Lavage de cerveau|Lavado de cerebro|Gehirnwäsche|Lavaggio del cervello|Lavagem cerebral|洗脳
Bullying|Harcèlement|Acoso escolar|Mobbing|Bullismo||いじめ
Butler|Majordome|Mayordomo||Maggiordomo|Mordomo|執事
Calligraphy|Calligraphie|Caligrafía|Kalligrafie|Calligrafia|Caligrafia|書道
Camping||Acampada||Campeggio|Acampamento|キャンプ
Cannibalism|Cannibalisme|Canibalismo|Kannibalismus|Cannibalismo|Canibalismo|カニバリズム
Card Battle|Combat de cartes|Batalla de cartas|Kartenduell|Battaglia di carte|Batalha de cartas|カードバトル
Cars|Voitures|Coches|Autos|Automobili|Carros|車
Centaur|Centaure|Centauro|Zentaur|Centauro|Centauro|ケンタウロス
CGI|Images de synthèse||||CGI|CG
Cheating|Infidélité|Infidelidad|Untreue|Tradimento|Traição|浮気
Cheerleading||Animación deportiva||||チアリーディング
Chibi||||||ちびキャラ
Chimera|Chimère|Quimera|Chimäre|Chimera|Quimera|キメラ
Chuunibyou||||||中二病
Circus|Cirque|Circo|Zirkus|Circo|Circo|サーカス
Class Struggle|Lutte des classes|Lucha de clases|Klassenkampf|Lotta di classe|Luta de classes|階級闘争
Classic Literature|Littérature classique|Literatura clásica|Klassische Literatur|Letteratura classica|Literatura clássica|古典文学
Classical Music|Musique classique|Música clásica|Klassische Musik|Musica classica|Música clássica|クラシック音楽
Clone||Clon|Klon|Clone|Clone|クローン
Coastal|Bord de mer|Costa|Küste|Costa|Litoral|海辺
Cohabitation|Colocation|Convivencia|Zusammenleben|Convivenza|Morar juntos|同居
College|Université|Universidad|Universität|Università|Universidade|大学
Coming of Age|Passage à l'âge adulte|Paso a la madurez|Erwachsenwerden|Crescita personale|Amadurecimento|成長
Conspiracy|Complot|Conspiración|Verschwörung|Cospirazione|Conspiração|陰謀
Cosmic Horror|Horreur cosmique|Horror cósmico|Kosmischer Horror|Orrore cosmico|Horror cósmico|コズミックホラー
Cosplay||||||コスプレ
Cowboys||Vaqueros||Cowboy|Caubóis|カウボーイ
Crafts|Artisanat|Artesanía|Handwerk|Artigianato|Artesanato|ものづくり
Creature Taming|Dressage de créatures|Doma de criaturas|Kreaturen zähmen|Addestramento di creature|Domar criaturas|モンスター育成
Crime||Crimen|Verbrechen|Crimine|Crime|犯罪
Criminal Organization|Organisation criminelle|Organización criminal|Verbrecherorganisation|Organizzazione criminale|Organização criminosa|犯罪組織
Crossdressing|Travestissement|Travestismo|Crossdressing|Travestitismo|Crossdressing|異性装
Crossover||||||クロスオーバー
Cult|Secte|Secta|Sekte|Setta|Seita|カルト
Cultivation|Cultivation (arts martiaux)|Cultivación|Kultivation|Coltivazione spirituale|Cultivo espiritual|修仙
Curses|Malédictions|Maldiciones|Flüche|Maledizioni|Maldições|呪い
Cute Boys Doing Cute Things|Quotidien de garçons mignons|Chicos adorables|Niedlicher Jungenalltag|Ragazzi adorabili|Garotos fofos|男子の日常
Cute Girls Doing Cute Things|Quotidien de filles mignonnes|Chicas adorables|Niedlicher Mädchenalltag|Ragazze adorabili|Garotas fofas|女子の日常
Cyberpunk||||||サイバーパンク
Cyborg||Cíborg|||Ciborgue|サイボーグ
Cycling|Cyclisme|Ciclismo|Radsport|Ciclismo|Ciclismo|自転車
Dancing|Danse|Baile|Tanz|Danza|Dança|ダンス
Death Game|Jeu mortel|Juego mortal|Todesspiel|Gioco mortale|Jogo mortal|デスゲーム
Delinquents|Délinquants|Delincuentes|Raufbolde|Teppisti|Delinquentes|不良
Demons|Démons|Demonios|Dämonen|Demoni|Demônios|悪魔
Denpa||||||電波系
Desert|Désert|Desierto|Wüste|Deserto|Deserto|砂漠
Detective|Détective||Detektiv||Detetive|探偵
Dinosaurs|Dinosaures|Dinosaurios|Dinosaurier|Dinosauri|Dinossauros|恐竜
Disability|Handicap|Discapacidad|Behinderung|Disabilità|Deficiência|障害
Dissociative Identities|Personnalités multiples|Identidad disociativa|Dissoziative Identität|Identità dissociativa|Identidade dissociativa|多重人格
Dragons||Dragones|Drachen|Draghi|Dragões|ドラゴン
Drawing|Dessin|Dibujo|Zeichnen|Disegno|Desenho|お絵描き
Drugs|Drogue|Drogas|Drogen|Droga|Drogas|薬物
Dullahan||||||デュラハン
Dungeon|Donjon|Mazmorra|Dungeon||Masmorra|ダンジョン
Dystopian|Dystopie|Distopía|Dystopie|Distopia|Distopia|ディストピア
E-Sports|E-sport|||||eスポーツ
Eco-Horror|Horreur écologique|Ecohorror|Öko-Horror||Eco-horror|エコホラー
Economics|Économie|Economía|Wirtschaft|Economia|Economia|経済
Educational|Éducatif|Educativo|Lehrreich|Educativo|Educativo|教育
Elderly Protagonist|Protagoniste âgé|Protagonista anciano|Ältere Hauptfigur|Protagonista anziano|Protagonista idoso|高齢の主人公
Elf|Elfe|Elfo||Elfo|Elfo|エルフ
Ensemble Cast|Plusieurs héros|Reparto coral|Ensemble|Cast corale|Elenco coletivo|群像劇
Environmental|Environnement|Medio ambiente|Umwelt|Ambiente|Meio ambiente|環境
Episodic|Épisodes indépendants|Episódico|Episodenhaft|Episodico|Episódico|一話完結
Ero Guro||||||エログロ
Espionage|Espionnage|Espionaje|Spionage|Spionaggio|Espionagem|スパイ
Estranged Family|Famille brisée|Familia distanciada|Entfremdete Familie|Famiglia divisa|Família distante|疎遠な家族
Exiled|Exil|Exilio|Verbannung|Esilio|Exílio|追放
Exorcism|Exorcisme|Exorcismo|Exorzismus|Esorcismo|Exorcismo|悪魔祓い
Fairy|Fée|Hada|Fee|Fata|Fada|妖精
Fairy Tale|Conte de fées|Cuento de hadas|Märchen|Fiaba|Conto de fadas|おとぎ話
Fake Relationship|Fausse relation|Relación fingida|Vorgetäuschte Beziehung|Finta relazione|Relacionamento falso|偽装恋愛
Family Life|Vie de famille|Vida familiar|Familienleben|Vita familiare|Vida em família|家族
Fashion|Mode|Moda|Mode|Moda|Moda|ファッション
Female Harem|Harem féminin|Harén femenino|Weiblicher Harem|Harem femminile|Harém feminino|ハーレム
Female Protagonist|Héroïne principale|Protagonista femenina|Weibliche Hauptfigur|Protagonista femminile|Protagonista feminina|女性主人公
Femboy||||||男の娘
Fencing|Escrime|Esgrima|Fechten|Scherma|Esgrima|フェンシング
Filmmaking|Cinéma|Cine|Filmemachen|Cinema|Cinema|映画制作
Firefighters|Pompiers|Bomberos|Feuerwehr|Pompieri|Bombeiros|消防士
Fishing|Pêche|Pesca|Angeln|Pesca|Pesca|釣り
Fitness|||||Fitness|フィットネス
Flash|Animation Flash|Animación Flash|Flash-Animation|Animazione Flash|Animação Flash|Flashアニメ
Food|Cuisine|Comida|Essen|Cibo|Comida|グルメ
Football||Fútbol|Fußball|Calcio|Futebol|サッカー
Foreign|À l'étranger|En el extranjero|Im Ausland|All'estero|No exterior|海外
Found Family|Famille de cœur|Familia elegida|Wahlfamilie|Famiglia per scelta|Família escolhida|疑似家族
Fugitive|Fugitif|Fugitivo|Auf der Flucht|Fuggitivo|Fugitivo|逃亡者
Full CGI|Tout en 3D|Todo en CGI|Komplett CGI|Tutto in CGI|Todo em CGI|フルCG
Full Color|Tout en couleur|A todo color|Vollfarbe|A colori|Todo colorido|フルカラー
Gambling|Jeux d'argent|Apuestas|Glücksspiel|Gioco d'azzardo|Jogos de azar|ギャンブル
Gangs||Pandillas|Banden|Bande|Gangues|ギャング
Gekiga||||||劇画
Gender Bending|Changement de sexe|Cambio de género|Geschlechtertausch|Cambio di genere|Troca de gênero|性転換
Ghost|Fantômes|Fantasmas|Geister|Fantasmi|Fantasmas|幽霊
Go|Jeu de go||||Go|囲碁
Goblin|Gobelins|Duendes|Goblins||Goblins|ゴブリン
Gods|Dieux|Dioses|Götter|Dei|Deuses|神
Golf|||||Golfe|ゴルフ
Gore||||||ゴア
Graduation Project|Projet de fin d'études|Proyecto de graduación|Abschlussprojekt|Progetto di laurea|Projeto de graduação|卒業制作
Guns|Armes à feu|Armas de fuego|Schusswaffen|Armi da fuoco|Armas de fogo|銃
Gyaru||||||ギャル
Handball||Balonmano||Pallamano|Handebol|ハンドボール
Henshin|Transformation (Henshin)|Transformación|Verwandlung|Trasformazione|Transformação|変身
Heterosexual|Hétérosexuel||Heterosexuell|Eterosessuale|Heterossexual|異性愛
Hikikomori||||||ひきこもり
Hip-hop Music|Hip-hop|Hip-hop|Hip-Hop|Hip-hop|Hip-hop|ヒップホップ
Historical|Historique|Histórico|Historisch|Storico|Histórico|歴史
Homeless|Sans-abri|Sin hogar|Obdachlos|Senzatetto|Sem-teto|ホームレス
Horticulture|Jardinage|Horticultura|Gartenbau|Giardinaggio|Jardinagem|園芸
Human Experimentation|Expériences humaines|Experimentos humanos|Menschenversuche|Esperimenti umani|Experimentos humanos|人体実験
Ice Sports|Sports de glace|Deportes de hielo|Eissport|Sport sul ghiaccio|Esportes no gelo|氷上スポーツ
Idol|Idoles|Idols|Idols||Idols|アイドル
Incest|Inceste|Incesto|Inzest|Incesto|Incesto|近親相姦
Indigenous Cultures|Cultures autochtones|Culturas indígenas|Indigene Kulturen|Culture indigene|Culturas indígenas|先住民文化
Inn|Auberge|Posada|Gasthaus|Locanda|Pousada|旅館
Inseki|Famille par alliance|Familia política|Angeheiratete Familie|Parentela acquisita|Parentes por afinidade|姻戚
Interspecies|Relations inter-espèces|Entre especies|Zwischen den Arten|Tra specie diverse|Entre espécies|異種族
Isekai||||||異世界
Iyashikei|Apaisant (Iyashikei)|Relajante (Iyashikei)|Beruhigend (Iyashikei)|Rilassante (Iyashikei)|Relaxante (Iyashikei)|癒し系
Jazz Music|Jazz|Jazz|Jazz|Jazz|Jazz|ジャズ
Josei||||||女性向け
Judo||||Judo|Judô|柔道
Kabuki||||||歌舞伎
Kaiju||||||怪獣
Karuta||||||かるた
Kemonomimi||||||ケモノミミ
Kids|Enfants|Infantil|Kinder|Bambini|Infantil|子供向け
Kingdom Management|Gestion de royaume|Gestión de un reino|Königreich führen|Gestione di un regno|Gestão de reino|国家運営
Konbini|Supérette (Konbini)|||||コンビニ
Kuudere||||||クーデレ
Lacrosse||||||ラクロス
Language Barrier|Barrière de la langue|Barrera del idioma|Sprachbarriere|Barriera linguistica|Barreira linguística|言葉の壁
LGBTQ+ Themes|Thèmes LGBTQ+|Temas LGBTQ+|LGBTQ+-Themen|Temi LGBTQ+|Temas LGBTQ+|LGBTQ+
Long Strip|Format webtoon|Formato webtoon|Webtoon-Format|Formato webtoon|Formato webtoon|縦読み
Lost Civilization|Civilisation perdue|Civilización perdida|Untergegangene Zivilisation|Civiltà perduta|Civilização perdida|失われた文明
Love Triangle|Triangle amoureux|Triángulo amoroso|Dreiecksbeziehung|Triangolo amoroso|Triângulo amoroso|三角関係
Mafia||||||マフィア
Magic|Magie|Magia|Magie|Magia|Magia|魔法
Mahjong||||||麻雀
Maids|Servantes (maids)|Sirvientas|Dienstmädchen|Cameriere|Empregadas|メイド
Makeup|Maquillage|Maquillaje|Make-up|Trucco|Maquiagem|メイク
Male Harem|Harem masculin|Harén masculino|Männlicher Harem|Harem maschile|Harém masculino|逆ハーレム
Male Protagonist|Héros masculin|Protagonista masculino|Männliche Hauptfigur|Protagonista maschile|Protagonista masculino|男性主人公
Manzai||||||漫才
Marriage|Mariage|Matrimonio|Ehe|Matrimonio|Casamento|結婚
Martial Arts|Arts martiaux|Artes marciales|Kampfkunst|Arti marziali|Artes marciais|武術
Matchmaking|Entremetteurs|Casamentero|Verkuppeln|Combinare coppie|Cupido|縁結び
Matriarchy|Matriarcat|Matriarcado|Matriarchat|Matriarcato|Matriarcado|女系社会
Medicine|Médecine|Medicina|Medizin|Medicina|Medicina|医療
Medieval|Moyen Âge|Medieval|Mittelalter|Medioevo|Medieval|中世
Memory Manipulation|Manipulation de la mémoire|Manipulación de la memoria|Gedächtnismanipulation|Manipolazione della memoria|Manipulação da memória|記憶操作
Mermaid|Sirènes|Sirenas|Meerjungfrauen|Sirene|Sereias|人魚
Meta||||||メタ
Metal Music|Metal|Metal|Metal|Metal|Metal|メタル
Middle East|Moyen-Orient|Oriente Medio|Naher Osten|Medio Oriente|Oriente Médio|中東
Military|Militaire|Militar|Militär|Militare|Militar|軍事
Mixed Gender Harem|Harem mixte|Harén mixto|Gemischter Harem|Harem misto|Harém misto|男女混合ハーレム
Mixed Media|Techniques mixtes|Técnica mixta|Mischtechnik|Tecnica mista|Técnica mista|ミクストメディア
Modeling|Mannequinat|Modelaje|Modeln|Moda e modelle|Modelagem|モデル
Monster Boy|Garçon monstre|Chico monstruo|Monsterjunge|Ragazzo mostro|Garoto monstro|人外男子
Monster Girl|Fille monstre|Chica monstruo|Monstermädchen|Ragazza mostro|Garota monstro|モンスター娘
Mopeds|Mobylettes|Ciclomotores||Motorini|Ciclomotores|原付
Motorcycles|Motos|Motos|Motorräder|Moto|Motos|バイク
Mountaineering|Alpinisme|Montañismo|Bergsteigen|Alpinismo|Montanhismo|登山
Musical Theater|Comédie musicale|Teatro musical|Musical|Musical|Teatro musical|ミュージカル
Mythology|Mythologie|Mitología|Mythologie|Mitologia|Mitologia|神話
Natural Disaster|Catastrophe naturelle|Desastre natural|Naturkatastrophe|Disastro naturale|Desastre natural|自然災害
Necromancy|Nécromancie|Nigromancia|Nekromantie|Negromanzia|Necromancia|死霊術
Nekomimi|Oreilles de chat|Orejas de gato|Katzenohren|Orecchie da gatto|Orelhas de gato|猫耳
Ninja||||||忍者
No Dialogue|Sans dialogue|Sin diálogos|Ohne Dialog|Senza dialoghi|Sem diálogos|セリフなし
Noir|Film noir|Cine negro|||Noir|ノワール
Non-fiction|Histoire vraie|No ficción|Sachgeschichte|Storia vera|Não ficção|ノンフィクション
Nudity|Nudité|Desnudez|Nacktheit|Nudità|Nudez|ヌード
Nun|Religieuse|Monja|Nonne|Suora|Freira|修道女
Office|Bureau|Oficina|Büro|Ufficio|Escritório|オフィス
Office Lady|Employée de bureau|Oficinista|Büroangestellte|Impiegata|Funcionária de escritório|OL
Oiran||||||花魁
Ojou-sama||||||お嬢様
Orphan|Orphelin|Huérfano|Waise|Orfano|Órfão|孤児
Otaku Culture|Culture otaku|Cultura otaku|Otaku-Kultur|Cultura otaku|Cultura otaku|オタク文化
Outdoor Activities|Activités de plein air|Actividades al aire libre|Outdoor-Aktivitäten|Attività all'aperto|Atividades ao ar livre|アウトドア
Pandemic|Pandémie|Pandemia|Pandemie|Pandemia|Pandemia|パンデミック
Parenthood|Être parent|Paternidad|Elternschaft|Genitorialità|Paternidade|子育て
Parkour||||||パルクール
Parody|Parodie|Parodia|Parodie|Parodia|Paródia|パロディ
Philosophy|Philosophie|Filosofía|Philosophie|Filosofia|Filosofia|哲学
Photography|Photographie|Fotografía|Fotografie|Fotografia|Fotografia|写真
Pirates||Piratas|Piraten|Pirati|Piratas|海賊
Poker||Póker|||Pôquer|ポーカー
Police||Policía|Polizei|Polizia|Polícia|警察
Politics|Politique|Política|Politik|Politica|Política|政治
Polyamorous|Polyamour|Poliamor|Polyamorie|Poliamore|Poliamor|ポリアモリー
Post-Apocalyptic|Post-apocalyptique|Postapocalíptico|Postapokalyptisch|Post-apocalittico|Pós-apocalíptico|終末後の世界
POV|Vue subjective|Punto de vista subjetivo|Ich-Perspektive|Soggettiva|Ponto de vista subjetivo|主観視点
Poverty|Pauvreté|Pobreza|Armut|Povertà|Pobreza|貧困
Pregnancy|Grossesse|Embarazo|Schwangerschaft|Gravidanza|Gravidez|妊娠
Primarily Adult Cast|Surtout des adultes|Mayoría de adultos|Vor allem Erwachsene|Soprattutto adulti|Maioria de adultos|大人中心
Primarily Animal Cast|Surtout des animaux|Mayoría de animales|Vor allem Tiere|Soprattutto animali|Maioria de animais|動物中心
Primarily Child Cast|Surtout des enfants|Mayoría de niños|Vor allem Kinder|Soprattutto bambini|Maioria de crianças|子供中心
Primarily Female Cast|Surtout des femmes|Mayoría de mujeres|Vor allem Frauen|Soprattutto donne|Maioria de mulheres|女性中心
Primarily Male Cast|Surtout des hommes|Mayoría de hombres|Vor allem Männer|Soprattutto uomini|Maioria de homens|男性中心
Primarily Teen Cast|Surtout des ados|Mayoría de adolescentes|Vor allem Jugendliche|Soprattutto adolescenti|Maioria de adolescentes|10代中心
Prison||Prisión|Gefängnis|Prigione|Prisão|刑務所
Prophecy|Prophétie|Profecía|Prophezeiung|Profezia|Profecia|予言
Proxy Battle|Combat par procuration|Combate por delegación|Stellvertreterkampf|Battaglia per procura|Batalha por procuração|代理戦争
Psychosexual|Psychosexuel|Psicosexual|Psychosexuell|Psicosessuale|Psicossexual|性心理
Puppetry|Marionnettes|Marionetas|Puppenspiel|Burattini|Marionetes|人形劇
Rakugo||||||落語
Real Robot|Robots réalistes|Robots realistas|Realistische Roboter|Robot realistici|Robôs realistas|リアルロボット
Rehabilitation|Réinsertion|Rehabilitación|Rehabilitation|Riabilitazione|Reabilitação|更生
Reincarnation|Réincarnation|Reencarnación|Wiedergeburt|Reincarnazione|Reencarnação|転生
Religion||Religión||Religione|Religião|宗教
Rescue|Sauvetage|Rescate|Rettung|Salvataggio|Resgate|救助
Restaurant||Restaurante||Ristorante|Restaurante|レストラン
Revenge|Vengeance|Venganza|Rache|Vendetta|Vingança|復讐
Reverse Isekai|Isekai inversé|Isekai inverso|Umgekehrter Isekai|Isekai inverso|Isekai reverso|逆異世界
Robots|||Roboter|Robot|Robôs|ロボット
Rock Music|Rock|Rock|Rock|Rock|Rock|ロック
Rotoscoping|Rotoscopie|Rotoscopia|Rotoskopie|Rotoscopio|Rotoscopia|ロトスコープ
Royal Affairs|Vie de cour|Asuntos reales|Leben am Hof|Vita di corte|Assuntos da realeza|王宮
Rugby||||||ラグビー
Rural|Campagne|Campo|Ländlich|Campagna|Campo|田舎
Samurai|Samouraïs|Samuráis|||Samurais|侍
Satire||Sátira||Satira|Sátira|風刺
School|École|Escuela|Schule|Scuola|Escola|学校
School Club|Club scolaire|Club escolar|Schulclub|Club scolastico|Clube escolar|部活
Scuba Diving|Plongée|Buceo|Tauchen|Immersioni|Mergulho|ダイビング
Seinen||||||青年
Shapeshifting|Métamorphose|Cambio de forma|Gestaltwandel|Mutaforma|Metamorfose|変身能力
Ships|Bateaux|Barcos|Schiffe|Navi|Navios|船
Shogi|Shōgi|||||将棋
Short-Form Chapter|Chapitres courts|Capítulos cortos|Kurze Kapitel|Capitoli brevi|Capítulos curtos|ショート
Shoujo|Shōjo||||Shoujo|少女
Shounen|Shōnen||||Shounen|少年
Shrine Maiden|Prêtresse (Miko)|Sacerdotisa (Miko)|Schreinmädchen|Sacerdotessa (Miko)|Sacerdotisa (Miko)|巫女
Skateboarding|Skateboard|Skate|Skateboarden|Skateboard|Skate|スケートボード
Skeleton|Squelettes|Esqueletos|Skelette|Scheletri|Esqueletos|骸骨
Slapstick|Humour burlesque|Humor físico||Comicità fisica|Comédia pastelão|ドタバタ
Slavery|Esclavage|Esclavitud|Sklaverei|Schiavitù|Escravidão|奴隷
Snowscape|Paysage enneigé|Paisaje nevado|Schneelandschaft|Paesaggio innevato|Paisagem nevada|雪景色
Software Development|Développement de logiciels|Desarrollo de software|Softwareentwicklung|Sviluppo software|Desenvolvimento de software|ソフトウェア開発
Space|Espace|Espacio|Weltraum|Spazio|Espaço|宇宙
Space Opera||||||スペースオペラ
Spearplay|Combat à la lance|Lucha con lanza|Speerkampf|Combattimento con la lancia|Luta com lança|槍術
Steampunk||||||スチームパンク
Stop Motion|Image par image||||Stop motion|ストップモーション
Succubus|Succube|Súcubo|Sukkubus|Succube|Súcubo|サキュバス
Suicide||Suicidio|Suizid|Suicidio|Suicídio|自殺
Sumo||||Sumo|Sumô|相撲
Super Power|Super-pouvoirs|Superpoderes|Superkräfte|Superpoteri|Superpoderes|超能力
Super Robot||||||スーパーロボット
Superhero|Super-héros|Superhéroes|Superhelden|Supereroi|Super-heróis|スーパーヒーロー
Surfing|Surf|Surf|Surfen|Surf|Surfe|サーフィン
Surreal Comedy|Humour absurde|Comedia surrealista|Absurder Humor|Commedia surreale|Comédia surreal|シュールギャグ
Survival|Survie|Supervivencia|Überleben|Sopravvivenza|Sobrevivência|サバイバル
Swimming|Natation|Natación|Schwimmen|Nuoto|Natação|水泳
Swordplay|Combat à l'épée|Lucha con espada|Schwertkampf|Combattimento con la spada|Luta com espada|剣術
Table Tennis|Tennis de table|Tenis de mesa|Tischtennis|Ping pong|Tênis de mesa|卓球
Tanks|Chars d'assaut|Tanques|Panzer|Carri armati|Tanques|戦車
Tanned Skin|Peau bronzée|Piel bronceada|Gebräunte Haut|Pelle abbronzata|Pele bronzeada|褐色肌
Teacher|Professeur|Profesor|Lehrkraft|Insegnante|Professor|教師
Teens' Love||||||ティーンズラブ
Tennis||Tenis|||Tênis|テニス
Terrorism|Terrorisme|Terrorismo|Terrorismus|Terrorismo|Terrorismo|テロ
Time Loop|Boucle temporelle|Bucle temporal|Zeitschleife|Loop temporale|Loop temporal|タイムループ
Time Manipulation|Manipulation du temps|Manipulación del tiempo|Zeitmanipulation|Manipolazione del tempo|Manipulação do tempo|時間操作
Time Skip|Saut dans le temps|Salto temporal|Zeitsprung|Salto temporale|Salto temporal|時間経過
Tokusatsu||||||特撮
Tomboy|Garçon manqué|Marimacho||Maschiaccio|Moleca|ボーイッシュ
Torture||Tortura|Folter|Tortura|Tortura|拷問
Tragedy|Tragédie|Tragedia|Tragödie|Tragedia|Tragédia|悲劇
Trains||Trenes|Züge|Treni|Trens|鉄道
Transgender|Transgenre|Transgénero||Transgender|Transgênero|トランスジェンダー
Travel|Voyage|Viaje|Reisen|Viaggio|Viagem|旅
Triads|Triades|Tríadas|Triaden|Triadi|Tríades|三合会
Tsundere||||||ツンデレ
Twins|Jumeaux|Gemelos|Zwillinge|Gemelli|Gêmeos|双子
Unrequited Love|Amour non partagé|Amor no correspondido|Unerwiderte Liebe|Amore non corrisposto|Amor não correspondido|片思い
Urban|En ville|Urbano|Großstadt|Urbano|Urbano|都会
Urban Fantasy|Fantasy urbaine|Fantasía urbana||Fantasy urbano|Fantasia urbana|現代ファンタジー
Vampire|Vampires|Vampiros|Vampire|Vampiri|Vampiros|吸血鬼
Vertical Video|Vidéo verticale|Vídeo vertical|Hochkantvideo|Video verticale|Vídeo vertical|縦型動画
Veterinarian|Vétérinaire|Veterinario|Tierarzt|Veterinario|Veterinário|獣医
Video Games|Jeux vidéo|Videojuegos|Videospiele|Videogiochi|Videogames|ゲーム
Vikings||Vikingos|Wikinger|Vichinghi|Vikings|ヴァイキング
Villainess|Méchante (Villainess)|Villana|Schurkin|Cattiva|Vilã|悪役令嬢
Virtual World|Monde virtuel|Mundo virtual|Virtuelle Welt|Mondo virtuale|Mundo virtual|仮想世界
Vocal Synth|Voix de synthèse|Voz sintética|Synthetische Stimme|Voce sintetica|Voz sintética|音声合成
Volleyball|Volley|Voleibol||Pallavolo|Vôlei|バレーボール
VTuber||||||VTuber
War|Guerre|Guerra|Krieg|Guerra|Guerra|戦争
Werewolf|Loups-garous|Hombres lobo|Werwölfe|Lupi mannari|Lobisomens|人狼
Wilderness|Nature sauvage|Naturaleza salvaje|Wildnis|Natura selvaggia|Natureza selvagem|大自然
Witch|Sorcières|Brujas|Hexen|Streghe|Bruxas|魔女
Work|Travail|Trabajo|Arbeit|Lavoro|Trabalho|仕事
Wrestling|Catch et lutte|Lucha libre|||Luta livre|プロレス・レスリング
Writing|Écriture|Escritura|Schreiben|Scrittura|Escrita|執筆
Wuxia||||||武侠
Yakuza||||||ヤクザ
Yandere||||||ヤンデレ
Youkai|Yōkai|||Yokai|Youkai|妖怪
Yuri||||||百合
Zombie|Zombies|Zombis|Zombies||Zumbis|ゾンビ
`;

const NAMES = new Map(
  ROWS.trim().split("\n").map((row) => {
    const [name, ...cells] = row.split("|");
    return [name, cells] as const;
  })
);

/** Theme name in the site language; themes AniList adds later keep their English name. */
export function tagName(name: string, lang: string): string {
  return NAMES.get(name)?.[LANGS.indexOf(lang)] || name;
}
