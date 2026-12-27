// Keep a resident's voice consistent when their service or schedule changes.
function voice(trait:string,request:string,praise:string,impact:string,patience=260,impactCost=0){
  return {trait,request,praise,impact,patience,impactCost};
}
export const customers={
  Amin:voice('Kind','Pelahan saja, asal selamat.','Bisai kita membawa. Terima kasih ah!','Kita inda apa-apa?',400),
  Farah:voice('Fussy','Jangan sampai bergagar ah.','Ani baru bisai, ngam banar!','Adui, sudah ku pesan tadi!',260,1),
  Hadi:voice('In a hurry','Aku ada meeting karang.','Sampat jua ku. Terima kasih!','Aduh, lambat tah lagi ni.',180),
  Murni:voice('Careful','Hati-hati di simpang ah.','Tenang rasaku tadi.','Bah, periksa dulu kereta atu.',320,.5),
  Iman:voice('Joker','Jangan sampai ke Tutong ah!','Nasib inda sampai Tutong!','Eh, ani jalan kah ombak?',300),
  Nadia:voice('Chatty','Ramai orang di Bandar hari ani?','Siuk jua becerita sama kita!','Apa bunyi tadi atu?',300),
  Hakim:voice('Quiet','Bah, jalan tah.','Terima kasih.','Adui.',280),
  Aisyah:voice('Encouraging','Santai saja, kita boleh!','Mantap! Teruskan ah.','Inda apa, cuba lagi.',360),
  Rafi:voice('Punctual','Ikut masa ah, ada janji ku.','Ngam masanya!','Adui, jam berapa sudah?',200),
  Nina:voice('Nervous','Aku takut laju bah.','Lega hatiku sudah sampai.','Astah, tekajut ku!',350,1),
  Danish:voice('Curious','Jalan mana kita pakai ani?','Baru ku tahu jalan ani!','Ada lubang kah tadi?',290),
  Suri:voice('Patient','Inda payah gagas, ku tunggu.','Alhamdulillah, sampai jua.','Beranti dulu kalau perlu.',480)
};
export type Customer=keyof typeof customers;
export function feedback(name:Customer,seconds:number,clean:boolean,condition:number){
  const v=customers[name],late=seconds>v.patience;
  const stars=Math.max(3,5-(late?.5:0)-(condition<65?1:0)-(clean?0:v.impactCost));
  const line=!clean?v.impact:late?'Lama jua tadi, terima kasih ah.':condition<65?'Baik servis kereta dulu ah.':v.praise;
  return {stars,line};
}
