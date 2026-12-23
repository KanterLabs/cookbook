import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Exercise the same TypeScript implementation on Node builds without native type stripping.
const source = readFileSync(new URL('../src/lib/step-amounts.ts',import.meta.url),'utf8');
const {outputText} = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
const {directions} = await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
const format = (items,steps) => directions(items,steps).map(x=>x.parts.map(
 part=>part.text+(part.amount??'')+(part.tail??'')).join(''));

assert.deepEqual(format([
 '2 large garlic cloves, grated', '⅓ cup freshly squeezed orange juice', '2 tablespoons lime juice',
 '¼ cup olive oil','1 teaspoon kosher salt','½ teaspoon freshly ground black pepper','1 pound pork tenderloin'
],['Whisk the garlic, orange juice, lime juice, olive oil, salt and pepper. Turn the pork in the marinade.',
 'Roast the pork for 18 minutes at 425°F.']),[
 'Whisk 2 cloves of garlic, ⅓ cup orange juice, 2 tbsp lime juice, ¼ cup olive oil, 1 tsp salt and ½ tsp pepper. Turn the pork (1 lb total) in the marinade.',
 'Roast the pork for 18 minutes at 425°F.'
]);
assert.deepEqual(format(['4 dill pickles','4 tablespoons unsalted butter','8 ounces Swiss cheese'],
 ['Slice the pickles and spread the butter.','Divide the Swiss and pickles between the rolls.']),
 ['Slice the pickles (4 total) and spread 4 tbsp butter.','Divide 8 oz Swiss and pickles between the rolls.']);
assert.deepEqual(format(['1 1/2 cups flour','200g strawberries','1–2 tbsp honey','Salt to taste'],
 ['Mix the flour with honey.','Add the strawberries and salt.']),
 ['Mix 1 1/2 cups flour with 1–2 tbsp honey.','Add 200 g strawberries and salt.']);
assert.deepEqual(format(['1 cup sugar, divided','½ tsp vanilla extract (optional)'],
 ['Use half the sugar.','Beat in the remaining sugar and vanilla.']),
 ['Use half the sugar (1 cup total).','Beat in the remaining sugar and vanilla (½ tsp · optional).']);
assert.deepEqual(format(['⅓ cup chocolate chips, divided'],
 ['Fold in most of the chocolate chips.','Top with the reserved chocolate chips.']),
 ['Fold in most of the chocolate chips (⅓ cup total).','Top with the reserved chocolate chips.']);
const explicit = ['Melt 1 tbsp of the butter.','Spread the remaining 2 tbsp butter over the bread.'];
assert.deepEqual(format(['3 tbsp butter, divided'],explicit),explicit);
assert.deepEqual(directions(['3 tbsp butter, divided'],explicit).map(step=>step.parts.find(p=>p.amount)?.amount),['1 tbsp','2 tbsp']);
for(const line of ['Add 1/2 cup milk.', 'Mix in a cup of milk.', 'Add milk (2 tbsp).','Pour 1½ cups of the milk.',
 'Pour 1 tbsp of warm milk.', 'Stir in 2 tablespoons chilled milk.']){
 assert.deepEqual(format(['2 cups milk'],[line]),[line]);
}
assert.deepEqual(format(['2 tbsp butter', '1 cup sour cream', '1 cup milk'],
 ['Butter the pan.', 'Mix in the cream.', 'Add a splash of milk.', 'Melt the butter.']),
 ['Butter the pan.', 'Mix in the cream.', 'Add a splash of milk (1 cup total).', 'Melt 2 tbsp butter.']);
assert.deepEqual(format(['1 egg','1 tbsp butter','1 lime','1 tsp salt'],
 ['Beat the eggplant.','Spread peanut butter.','Add lime zest to salted water.']),
 ['Beat the eggplant.','Spread peanut butter.','Add lime zest to salted water.']);
assert.deepEqual(format(['#Base','2 cups flour','#Swirl','1 tbsp flour','1 cup brown sugar','½ cup sugar'],
 ['#Base','Add the flour and brown sugar.','#Swirl','Add the sugar.']),
 ['#Base','Add the flour and 1 cup brown sugar.','#Swirl','Add ½ cup sugar.']);
assert.deepEqual(directions(['#Group','2 cups berries'],['#Group','Add the berries.','#Finish','Serve.'])
 .map(s=>s.number),[0,1,0,2]);
console.log('PASS · inline measures, divided portions, explicit amounts, fractions, headings and ambiguous names');
