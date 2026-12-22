/* Her bölüm tests/unit/alt-ust.test.ts içinde çözücüyle doğrulanır. */
(typeof globalThis !== "undefined" ? globalThis : window).ALT_UST_LEVELS = [
  { name: "İlk ilmek", map: ["S.o.E"], hint: "Mekik her adımda kumaşın bir üstünden, bir altından geçer. İlmekler yalnızca üstteyken toplanır." },
  { name: "Güve", map: ["SmomE"], hint: "Güve üstteki mekiği yer. Altından geçersen sana dokunamaz." },
  { name: "Dönüş", map: ["S.o.", "#m#.", "E.o."], hint: "Bütün ilmekleri topla, sonra çıkışa üstten var. Atkı ipi kendi üstünden geçemez." },
  { name: "Pıtrak", map: ["...E", "...m", "..#o", "o.S."] },
  { name: "Suyolu", map: ["m.o..", ".E#S.", "o..mo", "....."] },
  { name: "Çengel", map: [".....", "S....", "..#om", "om.#E", ".m.o."] },
  { name: "Koçboynuzu", map: ["...Sm", "o...o", "#..o#", "E#..o", "m.m.."] },
  { name: "Düğüm", map: ["S.om.E"], ties: 1, hint: "Düğüm at: bir sonraki adımda alt ve üst yer değiştirmez. Düğüm hakkın sınırlı." },
  { name: "Elibelinde", map: ["..o.S", "m.o#.", ".E.#.", "....o", "#..mm"], ties: 1 },
  { name: "Muska", map: ["o...om", ".#.mm#", ".#.o..", "..mS#.", ".E.o.."], ties: 1 },
  { name: "Kurtağzı", map: ["#.S.o.", ".#..#o", "mm.moE", "m.##.o", "o....."], ties: 1 },
  { name: "Göz", map: ["#.o.##", "m.o.S#", "o..mmo", "m#m...", "....#.", ".oE.#."], ties: 2 },
  { name: "Yıldız", map: ["..o.om", ".#mo#m", ".##Em.", "..S..o", "#mo##.", "m..o.."], ties: 2 },
  { name: "Hayat Ağacı", map: [".oo.#So", ".##.##m", "..#m...", "#m..##E", "mo.om..", ".#om#.."], ties: 2 },
];
