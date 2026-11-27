import { z } from 'zod';

/**
 * Os nomes próprios de estrelas aprovados pela União Astronômica Internacional (o catálogo do WGSN),
 * os de uma palavra só. São os codinomes dos agentes: cada agente novo recebe um que ainda está livre.
 * O catálogo só cresce: tirar um nome invalidaria o agente que já o usa.
 */
const CATALOG = `
  Acamar Achernar Achird Acrab Acrux Acubens Adhafera Adhara Adhil Ain Ainalrami Aladfar Alasia
  Albaldah Albali Albireo Alchiba Alcor Alcyone Aldebaran Alderamin Aldhanab Aldhibah Aldulfin
  Alfirk Algedi Algenib Algieba Algol Algorab Alhena Alioth Aljanah Alkaid Alkalurops Alkaphrah
  Alkarab Alkes Almaaz Almach Alnair Alnasl Alnilam Alnitak Alniyat Alphard Alphecca Alpheratz
  Alpherg Alrakis Alrescha Alruba Alsafi Alsciaukat Alsephina Alshain Alshat Altair Altais Alterf
  Aludra Alula Alya Alzirr Amadioha Ancha Angetenar Aniara Ankaa Anser Antares Arcalis Arcturus
  Arkab Arneb Ascella Ashlesha Aspidiske Atakoraka Athebyne Atik Atlas Atria Avior Axolotl
  Ayeyarwady Azelfafage Azha Azmidi Baekdu Beemim Beid Belel Belenos Bellatrix
  Betelgeuse Bharani Bibha Biham Bosona Botein Brachium Bubup Buna Bunda Canopus Capella Caph
  Castor Castula Cebalrai Ceibo Celaeno Cervantes Chalawan Chamukuy Chaophraya Chara Chason Chechia
  Chertan Citadelle Citala Cocibolca Copernicus Cujam Cursa Dabih Dalim Danfeng Deneb Denebola
  Diadem Diphda Dingolay Dofida Dombay Dschubba Dubhe Dziban Ebla Edasich Electra Elgafar Elkurud
  Elnath Eltanin Emiw Enif Errai Fafnir Fang Fawaris Felis Felixvarela Flegetonte Fomalhaut
  Formosa Fulu Fumalsamakah Funi Furud Fuyue Gacrux Gakyid Giausar Gienah Ginan
  Gloas Gomeisa Grumium Gudja Gumala Guniibuu Hadar Haedus Hamal Hassaleh Hatysa Helvetios
  Heze Hoggar Homam Hunahpu Hunor Iklil Illyrian Imai Inquill Intan Intercrus Irena Itonda Izar
  Jabbah Jishui Kaffaljidhma Kalausi Kamuy Kang Karaka Keid Khambalia Kitalpha Kochab
  Koeia Koit Kornephoros Kraz Kurhah Larawag Lesath Libertas Lich Liesma Lionrock
  Lucilinburhuc Lusitania Maasym Macondo Mago Mahasim Mahsati Maia Malmok Marfik Markab Markeb
  Marohu Marsic Matar Mazaalai Mebsuta Megrez Meissa Mekbuda Meleph Menkalinan Menkar Menkent
  Menkib Merak Merga Meridiana Merope Mesarthim Miaplacidus Mimosa Minchir Minelauva Mintaka Mira
  Mirach Miram Mirfak Mirzam Misam Mizar Moldoveanu Monch Montuno Morava Mothallah Mouhoun
  Mpingo Muliphein Muphrid Muscida Musica Muspelheim Nahn Naledi Naos Nashira Nasti Natasha
  Nekkar Nembus Nenque Nervia Nihal Nikawiy Nosaxa Nunki Nusakan Nushagak Nyamien Ogma Okab
  Paikauhale Parumleo Peacock Petra Phact Phecda Pherkad Phoenicia Piautos Pincoya Pipirima
  Pleione Poerava Polaris Polis Pollux Porrima Praecipua Procyon Propus Proxima Ran Rana
  Rapeto Rasalas Rasalgethi Rasalhague Rastaban Regulus Revati Rigel Rosaliadecastro Rotanev
  Ruchbah Rukbat Sabik Saclateni Sadachbia Sadalbari Sadalmelik Sadalsuud Sadr Sagarmatha Saiph
  Salm Samaya Sargas Sarin Sceptrum Scheat Schedar Segin Seginus Sham Shama Sharjah Shaula
  Sheliak Sheratan Sika Sirius Situla Skat Solaris Spica Sterrennacht Stribor Sualocin Subra
  Suhail Sulafat Syrma Tabit Taiyangshou Taiyi Talitha Tania Tapecue Tarazed Tarf Taygeta Tegmine
  Tejat Terebellum Theemin Thuban Tiaki Tianguan Tianyi Timir Tislit Titawin Tojil Toliman Tonatiuh
  Torcular Tuiren Tupa Tupi Tureis Ukdah Uklun Unukalhai Unurgunite Uruk Vega Veritate
  Vindemiatrix Wasat Wazn Wezen Wurren Xamidimura Xihe Xuange Yed Yildun Zaniah Zaurak Zavijava
  Zhang Zibal Zosma Zubenelgenubi Zubenelhakrabi Zubeneschamali
`;

/** Os codinomes possíveis, em ordem alfabética. */
export const STAR_NAMES: readonly string[] = CATALOG.trim().split(/\s+/);

/** O codinome de um agente: um nome do catálogo de estrelas. */
export const codenameSchema = z
  .string()
  .refine((name) => STAR_NAMES.includes(name), 'Use um nome do catálogo de estrelas.');

/** Os corpos de estrela do mascote de um agente. */
export const starShapeSchema = z.enum([
  'classic',
  'chubby',
  'pointy',
  'sparkle',
  'twinkle',
  'hexa',
  'hepta',
  'burst',
  'sun',
  'flower',
]);

/** As cores do mascote. */
export const starColorSchema = z.enum([
  'red',
  'coral',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'mint',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'pink',
  'rose',
]);

/** O avatar de um agente: o corpo e a cor do mascote. */
export const avatarSchema = z.strictObject({ shape: starShapeSchema, color: starColorSchema });

export type StarShape = z.infer<typeof starShapeSchema>;
export type StarColor = z.infer<typeof starColorSchema>;
