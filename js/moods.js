// Hand-written moods for every title "Pick for me" can offer. OMDb's genres are too blunt for this:
// they call Grave of the Fireflies an animation, which is true and no help at all at 9pm.
//
// Interface:
//   moodsOf(title)  -> string[]                                (best match first)
//   flagsOf(title)  -> { heavy, kids, friends, date }          (booleans)
//
// Letters: E on edge, W other worlds, C crime, L laugh, H heart-warming, P epic, T makes you think,
// R a good cry, A adrenaline, G gunsmoke. After the dash: h heavy going, k fine for children,
// f good with friends, d good for two.
// A film that joins the Top 250 later has no line here, so genresToMoods() makes a careful guess.

const TAGS = {
    tt0111161: "RP-h", // The Shawshank Redemption
    tt0068646: "CP-hf", // The Godfather
    tt0468569: "AC-f", // The Dark Knight
    tt0167260: "WP-f", // The Lord of the Rings: The Return of the King
    tt0108052: "RP-h", // Schindler's List
    tt0071562: "CP-h", // The Godfather Part II
    tt0050083: "TC-f", // 12 Angry Men
    tt0120737: "WP-f", // The Lord of the Rings: The Fellowship of the Ring
    tt1375666: "TWA-fd", // Inception
    tt0137523: "TC-f", // Fight Club
    tt0109830: "HR-d", // Forrest Gump
    tt0110912: "CL-f", // Pulp Fiction
    tt0167261: "WP-f", // The Lord of the Rings: The Two Towers
    tt0060196: "GP-f", // The Good, the Bad and the Ugly
    tt0816692: "WRP-fd", // Interstellar
    tt0133093: "AWT-f", // The Matrix
    tt0080684: "WPA-fk", // Star Wars: Episode V - The Empire Strikes Back
    tt0099685: "C-f", // GoodFellas
    tt0114369: "EC-h", // Seven
    tt0102926: "EC-h", // The Silence of the Lambs
    tt0120815: "PA-h", // Saving Private Ryan
    tt0076759: "WPA-fk", // Star Wars: Episode IV - A New Hope
    tt0120689: "R-h", // The Green Mile
    tt0103064: "AW-f", // Terminator 2: Judgment Day
    tt0073486: "R-h", // One Flew Over the Cuckoo's Nest
    tt0245429: "WH-dk", // Spirited Away
    tt0317248: "C-h", // City of God
    tt0118799: "RH-hd", // Life Is Beautiful
    tt0038650: "HR-dk", // It's a Wonderful Life
    tt0047478: "PA-", // Seven Samurai
    tt15097216: "C-h", // Jai Bhim
    tt0056058: "PT-h", // Harakiri
    tt1853728: "GA-f", // Django Unchained
    tt0172495: "PA-f", // Gladiator
    tt0482571: "T-fd", // The Prestige
    tt0407887: "CE-f", // The Departed
    tt0088763: "LW-fdk", // Back to the Future
    tt0110413: "AC-f", // Léon: The Professional
    tt0120586: "CR-h", // American History X
    tt0110357: "HR-dk", // The Lion King
    tt0114814: "CT-f", // The Usual Suspects
    tt6751668: "TE-f", // Parasite
    tt2582802: "TE-f", // Whiplash
    tt1675434: "HL-fd", // The Intouchables
    tt0253474: "R-h", // The Pianist
    tt0054215: "E-f", // Psycho
    tt0034583: "HR-d", // Casablanca
    tt9362722: "AW-fk", // Spider-Man: Across the Spider-Verse
    tt0095327: "R-h", // Grave of the Fireflies
    tt0064116: "G-", // Once Upon a Time in the West
    tt0095765: "HR-d", // Cinema Paradiso
    tt0027977: "L-dk", // Modern Times
    tt0021749: "LH-dk", // City Lights
    tt1345836: "AP-f", // The Dark Knight Rises
    tt0361748: "PE-f", // Inglourious Basterds
    tt4154796: "AP-f", // Avengers: Endgame
    tt0209144: "T-f", // Memento
    tt4154756: "AP-f", // Avengers: Infinity War
    tt0910970: "HW-dk", // WALL·E
    tt0081505: "E-f", // The Shining
    tt0119217: "HR-d", // Good Will Hunting
    tt0082971: "AP-f", // Raiders of the Lost Ark
    tt0078748: "EW-f", // Alien
    tt0090605: "AEW-f", // Aliens
    tt4633694: "AW-fk", // Spider-Man: Into the Spider-Verse
    tt15239678: "WP-f", // Dune: Part Two
    tt0078788: "PT-h", // Apocalypse Now
    tt2380307: "HR-dk", // Coco
    tt0047396: "ET-d", // Rear Window
    tt1187043: "LH-f", // 3 Idiots
    tt0086879: "PR-", // Amadeus
    tt0405094: "TER-", // The Lives of Others
    tt5311514: "HWR-d", // Your Name.
    tt0043014: "T-", // Sunset Boulevard
    tt0032553: "L-", // The Great Dictator
    tt0050825: "PR-h", // Paths of Glory
    tt0051201: "CT-", // Witness for the Prosecution
    tt8267604: "R-h", // Capernaum
    tt0057565: "CE-", // High and Low
    tt7286456: "CT-h", // Joker
    tt0169547: "T-h", // American Beauty
    tt1049413: "HR-dk", // Up
    tt0086190: "WA-fk", // Star Wars: Episode VI - Return of the Jedi
    tt0114709: "LH-fk", // Toy Story
    tt0338013: "TR-d", // Eternal Sunshine of the Spotless Mind
    tt0112573: "P-h", // Braveheart
    tt0086250: "C-f", // Scarface
    tt0435761: "HR-fk", // Toy Story 3
    tt0180093: "T-h", // Requiem for a Dream
    tt0113277: "CA-f", // Heat
    tt0062622: "WT-", // 2001: A Space Odyssey
    tt0364569: "ET-h", // Oldboy
    tt0057012: "L-f", // Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb
    tt0119698: "WP-d", // Princess Mononoke
    tt2106476: "ET-h", // The Hunt
    tt0087843: "C-h", // Once Upon a Time in America
    tt0056172: "P-", // Lawrence of Arabia
    tt0082096: "EP-h", // Das Boot
    tt0045152: "LH-dk", // Singin' in the Rain
    tt1832382: "T-h", // A Separation
    tt1255953: "TR-h", // Incendies
    tt5074352: "HP-f", // Dangal
    tt0053604: "LH-d", // The Apartment
    tt0022100: "EC-", // M
    tt0036775: "C-", // Double Indemnity
    tt8503618: "P-fd", // Hamilton
    tt0091251: "P-h", // Come and See
    tt0044741: "RT-", // Ikiru
    tt0055031: "PT-h", // Judgment at Nuremberg
    tt0100234: "T-", // Close-Up
    tt0048473: "R-h", // Pather Panchali
    tt0118849: "HR-dk", // Children of Heaven
    tt4430212: "CET-f", // Drishyam
    tt8108198: "ECL-f", // Andhadhun
    tt0040897: "GP-", // The Treasure of the Sierra Madre
    tt0055630: "AG-f", // Yojimbo
    tt0012349: "LR-k", // The Kid
    tt0042192: "T-", // All About Eve
    tt0089881: "P-h", // Ran
    tt0040522: "R-h", // Bicycle Thieves
    tt0017136: "W-", // Metropolis
    tt4729430: "HL-fdk", // Klaus
    tt1305806: "CT-", // The Secret in Their Eyes
    tt10272386: "RT-h", // The Father
    tt0057115: "PA-f", // The Great Escape
    tt0080678: "R-h", // The Elephant Man
    tt0059578: "G-f", // For a Few Dollars More
    tt0070735: "CL-f", // The Sting
    tt0053291: "L-fd", // Some Like It Hot
    tt0056592: "CR-", // To Kill a Mockingbird
    tt0031381: "P-d", // Gone with the Wind
    tt0053125: "EA-f", // North by Northwest
    tt0363163: "P-h", // Downfall
    tt0052357: "ET-", // Vertigo
    tt0105695: "G-h", // Unforgiven
    tt0033467: "T-", // Citizen Kane
    tt0347149: "WH-dk", // Howl's Moving Castle
    tt0084787: "EW-f", // The Thing
    tt0112641: "C-", // Casino
    tt0119488: "C-f", // L.A. Confidential
    tt6966692: "HL-fd", // Green Book
    tt0469494: "PT-h", // There Will Be Blood
    tt0457430: "WR-h", // Pan's Labyrinth
    tt8579674: "PE-h", // 1917
    tt0211915: "HL-d", // Amélie
    tt0093058: "P-h", // Full Metal Jacket
    tt0097576: "AL-f", // Indiana Jones and the Last Crusade
    tt1745960: "A-fd", // Top Gun: Maverick
    tt0066921: "T-h", // A Clockwork Orange
    tt1392214: "EC-h", // Prisoners
    tt0208092: "LC-f", // Snatch
    tt0075314: "CT-h", // Taxi Driver
    tt0268978: "RT-d", // A Beautiful Mind
    tt15398776: "PT-", // Oppenheimer
    tt0167404: "ET-fd", // The Sixth Sense
    tt0105236: "C-f", // Reservoir Dogs
    tt0107290: "AWE-f", // Jurassic Park
    tt0477348: "CEG-f", // No Country for Old Men
    tt0266543: "HL-dk", // Finding Nemo
    tt0266697: "A-f", // Kill Bill: Vol. 1
    tt0120382: "TL-fd", // The Truman Show
    tt1130884: "ET-f", // Shutter Island
    tt0372784: "AC-f", // Batman Begins
    tt0993846: "LC-f", // The Wolf of Wall Street
    tt0035446: "L-d", // To Be or Not to Be
    tt0050783: "R-", // Nights of Cabiria
    tt0015324: "L-k", // Sherlock Jr.
    tt0019254: "R-h", // The Passion of Joan of Arc
    tt0083922: "T-", // Fanny and Alexander
    tt0058946: "P-h", // The Battle of Algiers
    tt0036868: "RP-", // The Best Years of Our Lives
    tt0046438: "R-", // Tokyo Story
    tt0017925: "LA-k", // The General
    tt0032551: "R-h", // The Grapes of Wrath
    tt0025316: "LH-d", // It Happened One Night
    tt0050986: "TR-", // Wild Strawberries
    tt0015864: "L-k", // The Gold Rush
    tt0031679: "HR-", // Mr. Smith Goes to Washington
    tt0047296: "CR-", // On the Waterfront
    tt0041959: "CT-", // The Third Man
    tt0042876: "T-", // Rashomon
    tt0978762: "RL-", // Mary and Max
    tt0107207: "CR-h", // In the Name of the Father
    tt0046912: "EC-d", // Dial M for Murder
    tt0072684: "P-", // Barry Lyndon
    tt4016934: "ET-", // The Handmaiden
    tt0050976: "T-", // The Seventh Seal
    tt0113247: "C-h", // La haine
    tt3011894: "LE-f", // Wild Tales
    tt0050212: "PA-", // The Bridge on the River Kwai
    tt0129167: "HRW-dk", // The Iron Giant
    tt0052618: "P-", // Ben-Hur
    tt0353969: "CE-h", // Memories of Murder
    tt0059742: "HL-dk", // The Sound of Music
    tt0381681: "HT-d", // Before Sunset
    tt1028532: "RH-dk", // Hachi: A Dog's Tale
    tt0071315: "CT-", // Chinatown
    tt0112471: "H-d", // Before Sunrise
    tt0077416: "R-h", // The Deer Hunter
    tt0395169: "R-h", // Hotel Rwanda
    tt0081398: "R-h", // Raging Bull
    tt0096283: "H-dk", // My Neighbor Totoro
    tt0032138: "WH-dk", // The Wizard of Oz
    tt3170832: "RE-h", // Room
    tt0092005: "HR-f", // Stand by Me
    tt0070047: "E-f", // The Exorcist
    tt1454029: "HR-d", // The Help
    tt1291584: "AR-f", // Warrior
    tt1895587: "CT-", // Spotlight
    tt1979320: "A-f", // Rush
    tt1950186: "AP-fd", // Ford v Ferrari
    tt0071853: "L-f", // Monty Python and the Holy Grail
    tt5027774: "CR-", // Three Billboards Outside Ebbing, Missouri
    tt0120735: "LC-f", // Lock, Stock and Two Smoking Barrels
    tt0097165: "HR-d", // Dead Poets Society
    tt2119532: "PA-h", // Hacksaw Ridge
    tt0075148: "HA-f", // Rocky
    tt0073195: "E-f", // Jaws
    tt0405159: "R-h", // Million Dollar Baby
    tt0117951: "CL-", // Trainspotting
    tt2024544: "R-h", // 12 Years a Slave
    tt0116282: "CL-f", // Fargo
    tt1205489: "RC-", // Gran Torino
    tt0083658: "WT-", // Blade Runner
    tt0892769: "HWA-fdk", // How to Train Your Dragon
    tt0118715: "L-f", // The Big Lebowski
    tt2096673: "HR-dk", // Inside Out
    tt3315342: "AR-f", // Logan
    tt0382932: "HL-dk", // Ratatouille
    tt2278388: "LH-fd", // The Grand Budapest Hotel
    tt0088247: "AWE-f", // The Terminator
    tt1201607: "WP-f", // Harry Potter and the Deathly Hallows: Part 2
    tt0198781: "HL-fk", // Monsters, Inc.
    tt2267998: "ET-f", // Gone Girl
    tt1392190: "A-f", // Mad Max: Fury Road
    tt0434409: "AT-f", // V for Vendetta
    tt0264464: "LC-fd", // Catch Me If You Can
    tt0325980: "AL-f", // Pirates of the Caribbean: The Curse of the Black Pearl
    tt0047528: "R-", // La Strada
    tt0056801: "T-", // 8½
    tt0053198: "R-", // The 400 Blows
    tt0060827: "T-h", // Persona
    tt0032976: "E-d", // Rebecca
    tt0074958: "T-", // Network
    tt0061512: "R-", // Cool Hand Luke
    tt0087544: "WP-", // Nausicaä of the Valley of the Wind
    tt0092067: "WA-dk", // Castle in the Sky
    tt0245712: "CR-h", // Amores Perros
    tt0099348: "GP-", // Dances with Wolves
    tt0079470: "L-f", // Monty Python's Life of Brian
    tt7069210: "E-f", // The Conjuring: The Devil Made Me Do It
    tt4160708: "E-f", // Don't Breathe
    tt4281724: "E-h", // Terrifier
    tt3567288: "E-f", // The Visit
    tt9813792: "E-f", // From
    tt6079516: "E-f", // I See You
    tt3352390: "E-f", // Friend Request
    tt26753003: "E-f", // Trap
    tt3230854: "WP-", // The Expanse
    tt8134186: "WT-", // Devs
    tt1119644: "WT-", // Fringe
    tt0475784: "WT-f", // Westworld
    tt0903747: "CE-", // Breaking Bad
    tt3032476: "CT-", // Better Call Saul
    tt2802850: "CL-", // Fargo
    tt0773262: "CE-", // Dexter
    tt6263850: "LA-f", // Deadpool & Wolverine
    tt0058461: "G-f", // A Fistful of Dollars
    tt0063032: "G-h", // The Great Silence
    tt11613450: "G-", // Sanctified
    tt1520211: "E-f", // The Walking Dead
    tt2085059: "TWE-f", // Black Mirror
    tt9288030: "A-f", // Reacher
    tt0455275: "AE-f", // Prison Break
    tt0285331: "AE-f", // 24
    tt5675620: "A-", // The Punisher
    tt2017109: "A-f", // Banshee
    tt1839578: "AT-", // Person of Interest
    tt2193021: "A-f", // Arrow
    tt3743822: "E-", // Fear the Walking Dead
    tt13062500: "EA-", // The Walking Dead: Daryl Dixon
};

const MOOD = { E: "edge", W: "worlds", C: "crime", L: "laugh", H: "warm", P: "epic", T: "think", R: "cry", A: "action", G: "western" };

function genresToMoods(genres = []) {
    const has = (...g) => g.some((x) => genres.includes(x));
    const grim = has("War", "Horror", "Crime", "Thriller");
    const moods = [];
    if (has("Horror") || (has("Thriller") && !has("Comedy"))) moods.push("edge");
    if (has("Western")) moods.push("western");
    if (has("Sci-Fi", "Fantasy")) moods.push("worlds");
    if (has("Crime", "Film-Noir")) moods.push("crime");
    if (has("Action")) moods.push("action");
    if (has("Comedy") && !grim) moods.push("laugh");
    if (has("Family", "Romance") && !grim) moods.push("warm");
    if (has("War", "History")) moods.push("epic");
    if (has("Mystery")) moods.push("think");
    return moods.length ? moods : ["think"];
}

export function moodsOf(title) {
    const tag = TAGS[title.id];
    return tag ? [...tag.split("-")[0]].map((c) => MOOD[c]) : genresToMoods(title.genres);
}

export function flagsOf(title) {
    const tag = TAGS[title.id];
    // An untagged title is never offered for children, and counts as heavy if it is a war film.
    const f = tag ? tag.split("-")[1] : title.genres?.includes("War") ? "h" : "";
    return { heavy: f.includes("h"), kids: f.includes("k"), friends: f.includes("f"), date: f.includes("d") };
}
