export interface CityPreset { name: string; province: string; city: string; lng: number; lat: number }
export interface ProvincePreset { name: string; fullName: string; lng: number; lat: number }
export interface RegionBounds { minLng: number; maxLng: number; minLat: number; maxLat: number; centerLng: number; centerLat: number }

const DATA = "北京!:北京,116.4074,39.9042|天津!:天津,117.201,39.0842|河北:石家庄,114.5149,38.0423;唐山,118.1802,39.6309;秦皇岛,119.5996,39.9354;邯郸,114.5391,36.6256;邢台,114.5048,37.0706;保定,115.4646,38.874;张家口,114.8875,40.8244;承德,117.9624,40.953;沧州,116.8388,38.3045;廊坊,116.6838,39.538;衡水,115.6702,37.739|山西:太原,112.5489,37.8706;大同,113.3001,40.0768;阳泉,113.5805,37.8567;长治,113.1163,36.1954;晋城,112.8513,35.4907;朔州,112.4333,39.3316;晋中,112.7527,37.687;运城,111.007,35.0263;忻州,112.7342,38.4167;临汾,111.519,36.088;吕梁,111.1443,37.5183|内蒙古=内蒙古自治区:呼和浩特,111.7492,40.8426;包头,109.8404,40.6574;乌海,106.7942,39.655;赤峰,118.8869,42.2578;通辽,122.2434,43.6529;鄂尔多斯,109.7813,39.6083;呼伦贝尔,119.7657,49.2116;巴彦淖尔,107.3877,40.7432;乌兰察布,113.1326,40.9948;兴安盟=兴安盟,122.0377,46.0821;锡林郭勒=锡林郭勒盟,116.0482,43.9334;阿拉善=阿拉善盟,105.729,38.8519|辽宁:沈阳,123.4315,41.8057;大连,121.6147,38.914;鞍山,122.9946,41.1086;抚顺,123.9572,41.8809;本溪,123.7665,41.2942;丹东,124.3547,40.0005;锦州,121.127,41.1051;营口,122.2354,40.667;阜新,121.6703,42.0216;辽阳,123.237,41.2673;盘锦,122.0707,41.1199;铁岭,123.8424,42.2862;朝阳,120.4504,41.5735;葫芦岛,120.8369,40.711|吉林:长春,125.3235,43.8171;吉林,126.5496,43.8379;四平,124.3504,43.1664;辽源,125.1435,42.8879;通化,125.9397,41.7284;白山,126.4236,41.9399;松原,124.8251,45.1418;白城,122.839,45.6196;延边=延边朝鲜族自治州,129.5089,42.8913|黑龙江:哈尔滨,126.535,45.8038;齐齐哈尔,123.9182,47.3543;鸡西,130.9693,45.2951;鹤岗,130.2981,47.3499;双鸭山,131.1595,46.6469;大庆,125.1038,46.5893;伊春,128.8407,47.7275;佳木斯,130.3189,46.7999;七台河,131.0031,45.7713;牡丹江,129.6332,44.5517;黑河,127.5283,50.2453;绥化,126.9688,46.6538;大兴安岭=大兴安岭地区,124.118,50.4114|上海!:上海,121.4737,31.2304|江苏:南京,118.7969,32.0603;无锡,120.3119,31.4912;徐州,117.2841,34.2058;常州,119.9741,31.8112;苏州,120.5853,31.2989;南通,120.8943,31.9802;连云港,119.2216,34.5967;淮安,119.0153,33.6104;盐城,120.1636,33.3474;扬州,119.4129,32.3942;镇江,119.4258,32.1878;泰州,119.9231,32.4558;宿迁,118.2752,33.9632|浙江:杭州,120.1551,30.2741;宁波,121.544,29.8683;温州,120.6994,27.9943;嘉兴,120.7555,30.7461;湖州,120.0868,30.8943;绍兴,120.5802,30.0298;金华,119.6474,29.0791;衢州,118.8595,28.9701;舟山,122.2072,29.9853;台州,121.4208,28.6564;丽水,119.9228,28.4676|安徽:合肥,117.2272,31.8206;芜湖,118.4329,31.3529;蚌埠,117.3897,32.9163;淮南,116.9999,32.6255;马鞍山,118.5067,31.6705;淮北,116.7983,33.9558;铜陵,117.8121,30.9454;安庆,117.0635,30.5435;黄山,118.3375,29.7147;滁州,118.3171,32.3016;阜阳,115.8142,32.8901;宿州,116.9641,33.6461;六安,116.5197,31.7359;亳州,115.7787,33.8446;池州,117.4916,30.6648;宣城,118.7588,30.9407|福建:福州,119.2965,26.0745;厦门,118.0894,24.4798;莆田,119.0078,25.4541;三明,117.6387,26.2634;泉州,118.6757,24.8741;漳州,117.6471,24.513;南平,118.1777,26.6418;龙岩,117.0177,25.0751;宁德,119.5479,26.6657|江西:南昌,115.8582,28.6829;景德镇,117.1784,29.2688;萍乡,113.8547,27.6229;九江,116.0019,29.7051;新余,114.9174,27.8178;鹰潭,117.0692,28.2602;赣州,114.9336,25.8311;吉安,114.9929,27.113;宜春,114.4168,27.8156;抚州,116.3582,27.9492;上饶,117.9434,28.4549|山东:济南,117.12,36.6512;青岛,120.3826,36.0671;淄博,118.0549,36.8135;枣庄,117.3237,34.8105;东营,118.6747,37.434;烟台,121.4479,37.4638;潍坊,119.1618,36.7068;济宁,116.5871,35.4149;泰安,117.0876,36.2003;威海,122.1204,37.5131;日照,119.5269,35.4164;临沂,118.3564,35.1047;德州,116.3575,37.4341;聊城,115.9854,36.4567;滨州,117.9707,37.382;菏泽,115.4807,35.2338|河南:郑州,113.6254,34.7466;开封,114.3076,34.7973;洛阳,112.454,34.6197;平顶山,113.1928,33.7662;安阳,114.3928,36.0976;鹤壁,114.2973,35.7472;新乡,113.9268,35.303;焦作,113.2418,35.2159;濮阳,115.0293,35.7621;许昌,113.8526,34.0355;漯河,114.0165,33.5814;三门峡,111.2002,34.7724;南阳,112.5283,32.9908;商丘,115.6564,34.4142;信阳,114.0913,32.147;周口,114.6969,33.6261;驻马店,114.0223,33.0115;济源,112.6027,35.0671|湖北:武汉,114.3054,30.5931;黄石,115.0385,30.1997;十堰,110.798,32.6294;宜昌,111.2865,30.692;襄阳,112.1224,32.009;鄂州,114.8949,30.3919;荆门,112.1993,31.0354;孝感,113.9169,30.9246;荆州,112.2397,30.3352;黄冈,114.8723,30.4539;咸宁,114.3225,29.8414;随州,113.3825,31.6902;恩施=恩施土家族苗族自治州,109.4882,30.2722;仙桃,113.4545,30.3625;潜江,112.8993,30.4015;天门,113.1661,30.6633;神农架=神农架林区,110.6758,31.7443|湖南:长沙,112.9388,28.2282;株洲,113.1338,27.8274;湘潭,112.944,27.8297;衡阳,112.5719,26.8938;邵阳,111.4678,27.2389;岳阳,113.1289,29.3571;常德,111.6985,29.0316;张家界,110.4792,29.1171;益阳,112.3552,28.5539;郴州,113.0147,25.7705;永州,111.6134,26.4203;怀化,110.0016,27.5697;娄底,111.9945,27.6972;湘西=湘西土家族苗族自治州,109.7389,28.3117|广东:广州,113.2644,23.1291;韶关,113.5975,24.8104;深圳,114.0579,22.5431;珠海,113.5767,22.2707;汕头,116.6819,23.3541;佛山,113.1214,23.0215;江门,113.0819,22.5787;湛江,110.3594,21.2707;茂名,110.9255,21.663;肇庆,112.4651,23.0472;惠州,114.4162,23.1118;梅州,116.1222,24.2886;汕尾,115.3753,22.7862;河源,114.7004,23.7435;阳江,111.9822,21.858;清远,113.056,23.6818;东莞,113.7518,23.0207;中山,113.3928,22.5176;潮州,116.6226,23.657;揭阳,116.3728,23.5499;云浮,112.0444,22.9151|广西=广西壮族自治区:南宁,108.3665,22.817;柳州,109.4159,24.3255;桂林,110.2991,25.2742;梧州,111.2792,23.4769;北海,109.1199,21.4813;防城港,108.3547,21.6869;钦州,108.6541,21.981;贵港,109.5989,23.1115;玉林,110.181,22.6545;百色,106.6183,23.9024;贺州,111.5668,24.4036;河池,108.0853,24.6929;来宾,109.2215,23.7503;崇左,107.365,22.3773|海南:海口,110.1983,20.044;三亚,109.5119,18.2528;三沙,112.3386,16.831;儋州,109.5809,19.5209;琼海,110.4746,19.2584;文昌,110.7977,19.5433;万宁,110.3888,18.7962;五指山,109.5167,18.7769;东方,108.6518,19.102;陵水=陵水黎族自治县,110.0372,18.505|重庆!:重庆,106.5516,29.563|四川:成都,104.0668,30.5728;自贡,104.7784,29.339;攀枝花,101.7186,26.5823;泸州,105.4423,28.8718;德阳,104.3979,31.1269;绵阳,104.6791,31.4675;广元,105.8434,32.4354;遂宁,105.5929,30.5328;内江,105.0584,29.5802;乐山,103.7656,29.5521;南充,106.1107,30.8378;眉山,103.8485,30.0754;宜宾,104.6434,28.7518;广安,106.6332,30.456;达州,107.468,31.2096;雅安,103.0424,30.0105;巴中,106.7475,31.8679;资阳,104.6276,30.1289;阿坝=阿坝藏族羌族自治州,102.2247,31.8994;甘孜=甘孜藏族自治州,101.9623,30.0495;凉山=凉山彝族自治州,102.2673,27.8816|贵州:贵阳,106.6302,26.6477;六盘水,104.8304,26.5927;遵义,106.9274,27.7257;安顺,105.9476,26.2531;毕节,105.2915,27.284;铜仁,109.1896,27.7315;黔西南=黔西南布依族苗族自治州,104.9064,25.0879;黔东南=黔东南苗族侗族自治州,107.9829,26.5836;黔南=黔南布依族苗族自治州,107.5221,26.2532|云南:昆明,102.8329,24.8801;曲靖,103.7962,25.49;玉溪,102.5465,24.3518;保山,99.1618,25.112;昭通,103.7175,27.3383;丽江,100.2278,26.855;普洱,100.9665,22.8251;临沧,100.0888,23.8843;楚雄=楚雄彝族自治州,101.528,25.0455;红河=红河哈尼族彝族自治州,103.3748,23.3631;文山=文山壮族苗族自治州,104.2155,23.3985;西双版纳=西双版纳傣族自治州,100.7977,22.0077;大理=大理白族自治州,100.2257,25.5894;德宏=德宏傣族景颇族自治州,98.5849,24.4334;怒江=怒江傈僳族自治州,98.8567,25.8176;迪庆=迪庆藏族自治州,99.7022,27.8189|西藏=西藏自治区:拉萨,91.172,29.6525;日喀则,88.8806,29.2669;昌都,97.172,31.141;林芝,94.3615,29.6491;山南,91.7731,29.2371;那曲,92.0512,31.4762;阿里=阿里地区,80.1058,32.501|陕西:西安,108.9398,34.3416;铜川,108.9451,34.8967;宝鸡,107.2375,34.3629;咸阳,108.709,34.3296;渭南,109.5098,34.4994;延安,109.4897,36.5854;汉中,107.0233,33.0675;榆林,109.7346,38.2854;安康,109.0293,32.6848;商洛,109.9186,33.8704|甘肃:兰州,103.8343,36.0611;嘉峪关,98.2892,39.7731;金昌,102.188,38.5201;白银,104.1376,36.5448;天水,105.7249,34.5809;武威,102.638,37.9283;张掖,100.4498,38.9259;平凉,106.6651,35.5427;酒泉,98.4944,39.7325;庆阳,107.6436,35.7098;定西,104.6263,35.5807;陇南,104.922,33.4008;临夏=临夏回族自治州,103.2105,35.6012;甘南=甘南藏族自治州,102.911,34.9833|青海:西宁,101.7782,36.6171;海东,102.1042,36.5022;海北=海北藏族自治州,100.9009,36.9543;黄南=黄南藏族自治州,102.0152,35.5195;海南州=海南藏族自治州,100.6204,36.2864;果洛=果洛藏族自治州,100.245,34.4717;玉树=玉树藏族自治州,97.0066,33.0058;海西=海西蒙古族藏族自治州,97.3698,37.3771|宁夏=宁夏回族自治区:银川,106.2309,38.4872;石嘴山,106.383,39.0133;吴忠,106.1982,37.9975;固原,106.2426,36.0159;中卫,105.1968,37.5003|新疆=新疆维吾尔自治区:乌鲁木齐,87.6168,43.8256;克拉玛依,84.8892,45.5799;吐鲁番,89.1898,42.9514;哈密,93.5149,42.8185;昌吉=昌吉回族自治州,87.3082,44.0112;博尔塔拉=博尔塔拉蒙古自治州,82.0662,44.906;巴音郭楞=巴音郭楞蒙古自治州,86.1453,41.7641;阿克苏=阿克苏地区,80.2606,41.1688;克孜勒苏=克孜勒苏柯尔克孜自治州,76.1678,39.7146;喀什=喀什地区,75.9898,39.4704;和田=和田地区,79.9222,37.1142;伊犁=伊犁哈萨克自治州,81.3241,43.9169;塔城=塔城地区,82.9803,46.7454;阿勒泰=阿勒泰地区,88.1413,47.8449;石河子,86.0804,44.3053|香港=香港特别行政区:香港=香港,114.1694,22.3193|澳门=澳门特别行政区:澳门=澳门,113.5439,22.1987|台湾:台北,121.5654,25.033;新北,121.4628,25.012;桃园,121.301,24.9936;台中,120.6736,24.1477;台南,120.227,22.9997;高雄,120.3014,22.6273;花莲=花莲县,121.6015,23.9872"

export const CITY_PRESETS: CityPreset[] = []
export const PROVINCE_PRESETS: ProvincePreset[] = []
const CITY_BY_NAME = new Map<string, CityPreset>()
const CITY_BY_FULL = new Map<string, CityPreset>()
const PROV_BY_NAME = new Map<string, ProvincePreset>()
const PROV_BY_FULL = new Map<string, ProvincePreset>()
const CITIES_BY_PROV = new Map<string, CityPreset[]>()
const BOUNDS_CACHE = new Map<string, RegionBounds>()

for (const seg of DATA.split("|")) {
  const [ph, cs] = seg.split(":")
  const eq = ph.indexOf("=")
  const pName = eq >= 0 ? ph.slice(0, eq) : ph.endsWith("!") ? ph.slice(0, -1) : ph
  const pFull = eq >= 0 ? ph.slice(eq + 1) : ph.endsWith("!") ? pName + "市" : ph + "省"
  const list: CityPreset[] = []
  for (const item of cs.split(";")) {
    const [cn, lngS, latS] = item.split(",")
    const ceq = cn.indexOf("=")
    const name = ceq >= 0 ? cn.slice(0, ceq) : cn
    const city = ceq >= 0 ? cn.slice(ceq + 1) : cn + "市"
    const obj: CityPreset = { name, province: pFull, city, lng: +lngS, lat: +latS }
    CITY_PRESETS.push(obj)
    list.push(obj)
    if (!CITY_BY_NAME.has(name)) CITY_BY_NAME.set(name, obj)
    if (!CITY_BY_FULL.has(city)) CITY_BY_FULL.set(city, obj)
  }
  CITIES_BY_PROV.set(pFull, list)
  const first = list[0]
  const prov: ProvincePreset = { name: pName, fullName: pFull, lng: first.lng, lat: first.lat }
  PROVINCE_PRESETS.push(prov)
  PROV_BY_NAME.set(pName, prov)
  PROV_BY_FULL.set(pFull, prov)
}

const SUFFIX_RE = /(?:特别行政区|自治州|林区|地区|市|盟|县)$/
const PROV_SUFFIX_RE = /(?:维吾尔自治区|回族自治区|壮族自治区|特别行政区|自治区|省|市)$/
const norm = (s: string, re: RegExp) => { const raw = (s || "").trim(); return { raw, clean: raw.replace(re, "") || raw } }

export function findCityPreset(cityName: string): CityPreset | undefined {
  const { raw, clean } = norm(cityName, SUFFIX_RE)
  if (!raw) return undefined
  const hit = CITY_BY_NAME.get(raw) || CITY_BY_NAME.get(clean) || CITY_BY_FULL.get(raw)
  if (hit) return hit
  if (clean.length >= 2) {
    const p = CITY_PRESETS.find(c => c.name.startsWith(clean) || c.city.startsWith(raw))
    if (p) return p
  }
  return (
    CITY_PRESETS.find(c => clean.includes(c.name) || raw.includes(c.city)) ||
    (clean.length >= 2 ? CITY_PRESETS.find(c => c.name.includes(clean) || c.city.includes(clean)) : undefined)
  )
}

export function searchCityPresets(query: string, limit = 8): CityPreset[] {
  const { raw, clean } = norm(query, SUFFIX_RE)
  if (!raw) return []
  const scored: { item: CityPreset; score: number }[] = []
  for (const c of CITY_PRESETS) {
    const score =
      c.name === raw || c.name === clean || c.city === raw ? 4
      : c.name.startsWith(clean) || c.city.startsWith(raw) ? 3
      : c.name.includes(clean) || c.city.includes(raw) || (clean.length >= 2 && clean.includes(c.name)) ? 2
      : c.province.includes(raw) || c.province.includes(clean) ? 1 : 0
    if (score) scored.push({ item: c, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, Math.max(1, limit)).map(s => s.item)
}

export function findProvincePreset(regionName: string): ProvincePreset | undefined {
  const { raw, clean } = norm(regionName, PROV_SUFFIX_RE)
  if (!raw) return undefined
  return (
    PROV_BY_NAME.get(raw) || PROV_BY_NAME.get(clean) || PROV_BY_FULL.get(raw) ||
    (clean.length >= 2 ? PROVINCE_PRESETS.find(p => p.name.startsWith(clean) || p.fullName.startsWith(raw)) : undefined) ||
    PROVINCE_PRESETS.find(p => clean.includes(p.name) || raw.includes(p.fullName))
  )
}

export function searchProvincePresets(query: string, limit = 8): ProvincePreset[] {
  const { raw, clean } = norm(query, PROV_SUFFIX_RE)
  if (!raw) return PROVINCE_PRESETS.slice(0, limit)
  const scored: { item: ProvincePreset; score: number }[] = []
  for (const p of PROVINCE_PRESETS) {
    const score =
      p.name === raw || p.name === clean || p.fullName === raw ? 4
      : p.name.startsWith(clean) || p.fullName.startsWith(raw) ? 3
      : p.name.includes(clean) || p.fullName.includes(raw) || (clean.length >= 2 && clean.includes(p.name)) ? 2 : 0
    if (score) scored.push({ item: p, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, Math.max(1, limit)).map(s => s.item)
}

export function getProvinceCities(regionName: string): CityPreset[] {
  const prov = findProvincePreset(regionName)
  return prov ? CITIES_BY_PROV.get(prov.fullName) || [] : []
}

export function getProvinceBounds(regionName: string): RegionBounds | null {
  const prov = findProvincePreset(regionName)
  if (!prov) return null
  const cached = BOUNDS_CACHE.get(prov.fullName)
  if (cached) return cached
  const cities = CITIES_BY_PROV.get(prov.fullName) || []
  let rawMinLng = Infinity, rawMaxLng = -Infinity, rawMinLat = Infinity, rawMaxLat = -Infinity
  if (cities.length) {
    for (const c of cities) {
      if (c.lng < rawMinLng) rawMinLng = c.lng
      if (c.lng > rawMaxLng) rawMaxLng = c.lng
      if (c.lat < rawMinLat) rawMinLat = c.lat
      if (c.lat > rawMaxLat) rawMaxLat = c.lat
    }
  } else { rawMinLng = rawMaxLng = prov.lng; rawMinLat = rawMaxLat = prov.lat }
  const padLng = cities.length <= 1 ? 0.9 : Math.max(1.3, (rawMaxLng - rawMinLng) * 0.2)
  const padLat = cities.length <= 1 ? 0.7 : Math.max(1.1, (rawMaxLat - rawMinLat) * 0.22)
  const minLng = Math.max(73.4, +(rawMinLng - padLng).toFixed(4))
  const maxLng = Math.min(135.2, +(rawMaxLng + padLng).toFixed(4))
  const minLat = Math.max(16.0, +(rawMinLat - padLat).toFixed(4))
  const maxLat = Math.min(53.6, +(rawMaxLat + padLat).toFixed(4))
  const res: RegionBounds = { minLng, maxLng, minLat, maxLat, centerLng: +((minLng + maxLng) / 2).toFixed(4), centerLat: +((minLat + maxLat) / 2).toFixed(4) }
  BOUNDS_CACHE.set(prov.fullName, res)
  return res
}

export function resolveCityCenter(cityName: string): { lng: number; lat: number } {
  const hit = findCityPreset(cityName) || findProvincePreset(cityName)
  return hit ? { lng: hit.lng, lat: hit.lat } : { lng: 116.4074, lat: 39.9042 }
}

export function resolveRegionCenter(regionName: string, scope: "city" | "province" = "city"): { lng: number; lat: number } {
  if (scope === "province") {
    const prov = findProvincePreset(regionName)
    if (prov) return { lng: prov.lng, lat: prov.lat }
  }
  return resolveCityCenter(regionName)
}
