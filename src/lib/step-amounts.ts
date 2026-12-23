// Add references at read time only. The editor, stored revisions and source text stay verbatim.
export type StepPart = { text: string; amount?: string; tail?: string };
export type Direction = { text: string; number: number; parts: StepPart[] };
type Ingredient = { amount: string; divided: boolean; optional: boolean };
type Match = {
 ingredient: Ingredient; suffix: string; start: number; end: number;
 explicit: RegExpMatchArray | null; partial: boolean; optional: boolean;
};

const fraction = '[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]';
const number = String.raw`(?:\d+(?:[ -]\d+[/⁄]\d+|[/⁄]\d+|[.,]\d+| ?${fraction})?|${fraction}|[.,]\d+)`;
const quantityPattern = String.raw`${number}(?:\s*(?:–|—|-|to)\s*${number})?`;
const unitPattern = String.raw`(?:cups?|tablespoons?|teaspoons?|tbsps?|tbs|tsps?|fl\.? oz|ounces?|oz|pounds?|lbs?|kilograms?|kg|grams?|g|milligrams?|mg|millilit(?:er|re)s?|ml|lit(?:er|re)s?|l|quarts?|pints?|gallons?|pinch(?:es)?|dashes|dash|sticks?|slices?|cans?|handfuls?|cloves?|sprigs?|bunch(?:es)?|packets?)\b\.?`;
const measurement = new RegExp('^('+quantityPattern+')\\s*('+unitPattern+')?(?=\\s|$)', 'i');
const descriptor = 'large|small|medium|freshly|fresh|squeezed|finely|thinly|roughly|chopped|crushed|sliced|diced|minced|grated|melted|softened|unsalted|salted|dried|ground|kosher|fine|flaky|boneless|skinless|shredded|chilled|cold|warm|optional|ripe|peeled|packed|all-purpose|rolled|shaved';
const descriptors = new RegExp('^(?:'+descriptor+')$','i');
const amountBefore = new RegExp('((?:'+quantityPattern+'|\\b(?:one|two|three|four|five|six|seven|eight|nine|ten|dozen|an?))'+
 String.raw`(?:\s*${unitPattern})?)(?:\s+of)?(?:\s+(?:the|your|remaining|reserved|extra|each|${descriptor}))*$`, 'i');
const amountAfter = new RegExp('^\\s*(?:[(]|[–—:])\\s*'+number);

const portion = /\b(?:remaining|remainder|rest|half|third|quarter|reserved|reserve|divided|some|part|most|little|few|extra|more|another|each|per|splash|a drizzle|a sprinkle|dollop)\b/i;
const words = /[\p{L}]+(?:[-’'][\p{L}]+)*/gu;
const abbreviations: Record<string,string> = {
 tablespoon:'tbsp', tablespoons:'tbsp', teaspoon:'tsp', teaspoons:'tsp',
 pound:'lb', pounds:'lb', ounce:'oz', ounces:'oz'
};

function names(line: string) {
 const core = line.split(/[,;(]|\s+(?:or|for|plus|at room temperature|to taste)\b/i,1)[0];
 const tokens:string[] = core.toLowerCase().match(words) ?? [];
 const aliases = new Map<string,string>();
 // Keep compound names together. Short forms are deliberately limited, e.g. no "oil" for olive oil.
 while (tokens.length && tokens.length <= 16) {
  const name = tokens.join(' ');
  aliases.set(name,'');
  if (!descriptors.test(tokens[0])) break;
  tokens.shift();
 }
 const name = tokens.join(' ');
 if (/^sour dill pickles?$/.test(name)) {
  aliases.set(tokens.slice(1).join(' '),'');
  aliases.set(tokens[2],'');
 }
 // Allow ordinary shorthand without treating every last word as a separate ingredient.
 if (/^[a-z]+ (?:tenderloin|loin|breasts?|thighs?|extract)$/.test(name) ||
     /^(?:swiss|parmesan|cheddar|feta|mozzarella) cheese$/.test(name)) aliases.set(tokens[0],'');
 if (/^(?:black pepper|yellow mustard|deli ham|dill pickles?|cherry tomatoes|mini marshmallows)$/.test(name))
  aliases.set(tokens[1],'');
 if (/^(?:\w+ )?sandwich rolls?$/.test(name)) aliases.set(tokens.at(-1)!,'');
 if (name.endsWith(' cloves')||name.endsWith(' clove')) aliases.set(tokens.slice(0,-1).join(' '),tokens.at(-1)!);
 if (/\bcrackers?(?: sheets?)?$/.test(name)){
  aliases.set(name.replace(/crackers?(?: sheets?)?$/,'cracker crumbs'),/sheets?$/.test(name)?tokens.at(-1)!:'');
 }
 for(const [alias,suffix] of [...aliases]){
  if(/\b(?:eggs|carrots|onions|potatoes|tomatoes|lemons|limes|apples|rolls|pickles|cloves|berries)$/.test(alias)){
   aliases.set(alias.replace(/ies$/,'y').replace(/oes$/,'o').replace(/s$/,''),suffix);
  }
 }
 return aliases;
}

function ingredientIndex(items:string[]) {
 const index = new Map<string, { ingredient: Ingredient; suffix: string } | null>();
 for (const item of items) {
  if (item.startsWith('#')) continue;
  const match = item.match(measurement);
  const unit = match?.[2] ?? '';
  const quantity = match ? [match[1],abbreviations[unit.toLowerCase()] ?? unit].filter(Boolean).join(' ') : '';
  const ingredient = {amount:quantity, divided:/\b(?:divided|split|reserved)\b/i.test(item), optional:/\boptional\b/i.test(item)};
  const label = item.slice(match?.[0].length ?? 0).trim().replace(/^of\s+/i,'');
  for (const [name,suffix] of names(label)) {
   // Ambiguous and unmeasured names also occupy their place, blocking shorter matches.
   index.set(name,index.has(name)||!quantity ? null : {ingredient,suffix});
  }
 }
 return index;
}

function matches(text:string,index:ReturnType<typeof ingredientIndex>) {
 const tokens = [...text.matchAll(words)];
 const found: Match[] = [];
 for(let i=0; i<tokens.length; i++){
  const start=tokens[i].index;
  let last=-1, phrase='';
  for(let j=i;j<Math.min(i+16,tokens.length);j++){
   const word=tokens[j];
   if(j>i && !/^\s+$/.test(text.slice(tokens[j-1].index+tokens[j-1][0].length,word.index)))break;
   phrase+=(j===i?'':' ')+word[0].toLowerCase();
   if(index.has(phrase))last=j;
  }
  if(last===-1)continue;
  const end=tokens[last].index+tokens[last][0].length;
  const name=text.slice(start,end).toLowerCase().replace(/\s+/g,' ');
  const ref=index.get(name);
  i=last;
  if(!ref)continue;
  const before=text.slice(Math.max(0,start-85),start).trimEnd();
  const after=text.slice(end,end+65);
  // "Butter the pan" and "salt the water" describe actions, not measured additions.
  if (/^(?:butter|salt|oil|pepper)$/.test(name) && /^\s+(?:the|an?|two|each|your)\b/i.test(after))continue;
  // Do not insert into a compound name, e.g. the lemon in "lemon zest".
  if(/^\s+(?:juice|zest|extract|oil|sauce|powder|mixture|paste|syrup|flour|milk|broth|stock|seeds?)\b/i.test(after)
   ||amountAfter.test(after))continue;
  // Avoid attaching pantry staples to different ingredients, e.g. butter in peanut butter.
  if (/\b(?:peanut|almond|apple|cocoa|sunflower|cashew|brown|powdered|coconut|garlic|onion|sesame|fish|soy|sea|white|black|rice)\s*$/i.test(before))continue;
  const explicit=before.match(amountBefore);
  const partial=portion.test(before.split(/[,;.!?]|\b(?:and|with|then)\b/i).at(-1)!)||/^\s*(?:,?\s*divided|to taste|as needed|per |for serving)\b/i.test(after);
  found.push({...ref,start,end,explicit,partial,optional:/\boptional\s*$/i.test(before)||/^\s*\(?optional\b/i.test(after)});
 }
 return found;
}

// Keep explicit portions in place. Only supply a missing amount at the first clear
// use. A whole-recipe reference for a divided ingredient goes *after* the name.
const simpleObject=/(?:[,;:]|\b(?:add|beat|blend|boil|combine|cook|divide|drizzle|fold in|heat|in|melt|mix|pour|scatter|sift|slice|sprinkle|spread|stir|toss|use|warm|whip|whisk|with|and|or))$/i;
const needsOf=/\b(?:cloves?|slices?|cans?|sticks?|bunches|packets?|pinch|sprigs?|sheets?|handfuls?)$/i;

function annotate(text:string, matches:Match[], byIngredient:Map<Ingredient,Match[]>){
 const parts:StepPart[]=[];
 let cursor=0;
 function append(start:number,end:number,part:StepPart){
  if(start<cursor)return;
  if(start>cursor)parts.push({text:text.slice(cursor,start)});
  parts.push(part);
  cursor=end;
 }
 for(const match of matches){
  const {ingredient,start,end,explicit,suffix}=match;
  const before=text.slice(0,start);
  if(explicit){
   if(/\p{N}/u.test(explicit[1])){
    const left=before.trimEnd().length-explicit[0].length;
    append(left,end,{text:'',amount:explicit[1],tail:text.slice(left+explicit[1].length,end)});
   }
   continue;
  }
  const uses=byIngredient.get(ingredient)!;
  if(match!==uses[0])continue;
  const amount=[ingredient.amount,suffix].filter(Boolean).join(' ');
  const total=ingredient.divided || uses.length>1 || match.partial;
  const optional=ingredient.optional&&!match.optional;
  const prefix=before.match(/\b(the|optional)\s+$/i);
  const left=prefix ? start-prefix[0].length : start;
  const context=before.slice(0,left).trimEnd();
  if(total || optional || !simpleObject.test(context)){
   const label=[amount,total?'total':'',optional?'· optional':''].filter(Boolean).join(' ');
   append(start,end,{text:text.slice(start,end)+' ',amount:'('+label+')'});
  }else{
   const noun=prefix?.[1].toLowerCase()==='the'?start:left;
   append(left,end,{text:'',amount,tail:(needsOf.test(amount)?' of ':' ')+text.slice(noun,end)});
  }
 }
 if(cursor<text.length)parts.push({text:text.slice(cursor)});
 return parts;
}

export function directions(items:string[], instructions:string[]): Direction[] {
 const index=ingredientIndex(items);
 const mentions=instructions.map(text=>text.startsWith('#')?[]:matches(text,index));
 const byIngredient=new Map<Ingredient,Match[]>();
 for(const match of mentions.flat()){
  const group=byIngredient.get(match.ingredient) ?? [];
  group.push(match);
  byIngredient.set(match.ingredient,group);
 }
 let number=0;
 return instructions.map((text,i)=>({
  text,number:text.startsWith('#')?0:++number,parts:annotate(text,mentions[i],byIngredient)
 }));
}
