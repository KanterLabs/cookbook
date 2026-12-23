// Written for the temporary local demo. Each item becomes a published revision in that database.
export const recipes = [
  {
    title: 'Burst Tomato Pasta', art: 'tomato', tags: 'Weeknight, Pasta',
    makes: 'Serves 2', prep: '5 min', cook: '15 min', total: '20 min',
    ingredients: [
      '6 oz spaghetti', '2 tbsp olive oil', '2 garlic cloves, sliced',
      '1 pint cherry tomatoes', '¼ tsp fine salt, plus more for pasta water',
      'A handful of fresh basil', '2 tbsp grated Parmesan'
    ],
    steps: [
      'Boil the spaghetti in salted water until just shy of al dente. Save a cup of the cooking water, then drain.',
      'Warm the olive oil in a wide skillet. Add the garlic and stir until fragrant, about 30 seconds.',
      'Add the tomatoes and salt. Cook until the skins split, then press gently with a wooden spoon.',
      'Toss in the spaghetti with a splash of pasta water. Stir for a minute until the sauce clings to the strands.',
      'Tear the basil over the pasta and finish with Parmesan.'
    ],
    notes: 'A pinch of red pepper flakes in the garlic oil gives the sauce a little heat.'
  },
  {
    title: 'Lemon Ricotta Toast', art: 'lemon', tags: 'Breakfast, Citrus',
    makes: 'Serves 2', total: '10 min',
    ingredients: ['2 slices sourdough', '½ cup ricotta', '1 lemon', '2 tsp honey', 'A pinch of flaky salt'],
    steps: ['Toast the bread until the edges turn golden.',
      'Whip the ricotta with a teaspoon each of finely grated lemon zest and lemon juice.',
      'Spread over the toast and finish with honey and flaky salt.']
  },
  {
    title: 'Blueberry Crumble', art: 'berry', tags: 'Dessert, Fruit',
    makes: 'Serves 4', total: '40 min',
    ingredients: ['2 cups blueberries', '1 tbsp cornstarch', '2 tbsp sugar', '½ cup rolled oats',
      '¼ cup all-purpose flour', '3 tbsp melted butter', '2 tbsp brown sugar', 'Pinch of salt'],
    steps: ['Heat the oven to 375°F. Toss berries, cornstarch and sugar in a small baking dish.',
      'Mix oats, flour, melted butter, brown sugar and salt until clumpy. Scatter over the fruit.',
      'Bake for about 30 minutes until the filling bubbles and the crumbs turn golden. Cool slightly before serving.']
  },
  {
    title: 'Herby Baked Eggs', art: 'egg', tags: 'Brunch',
    makes: 'Serves 2', total: '25 min',
    ingredients: ['1 tsp butter', '2 eggs', '2 tbsp cream', '1 tbsp chopped chives', 'Salt and black pepper'],
    steps: ['Heat the oven to 350°F. Butter two small ramekins.',
      'Crack an egg into each. Divide the cream and season with salt and pepper.',
      'Bake until whites and yolks are set, about 15–20 minutes. Scatter the chives over the eggs.']
  }
];
