"""Explicit live opt-in. Uses generated original material only."""
import base64,sys,os,io
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'worker'))
from PIL import Image,ImageDraw,ImageFont
from luna import extract
def picture(text):
    im=Image.new('RGB',(1060,300),'#fff6db')
    ImageDraw.Draw(im).multiline_text((30,30),text,font=ImageFont.truetype('DejaVuSans.ttf',42),fill='#31362c')
    out=io.BytesIO();im.save(out,'JPEG')
    return base64.b64encode(out.getvalue()).decode()
if '--live' not in sys.argv:
    raise SystemExit('Specify --live for the two synthetic Luna calls')
sources=[picture('Berry crumble\n2 cups berries\n½ cup oats\n3 tbsp butter'),picture('Put berries in a baking dish.\nRub butter into oats, sprinkle on top.\nBake at 375°F for 30 minutes.')]
for text in ('','Berry crumble. Ingredients: 1 cup oats, 2 cups berries, 3 tbsp butter. Combine and bake at 375°F for 30 minutes.'):
    r=extract({'photos':sources,'text':text},os.environ['CLIPROXY_API_KEY'])
    assert '375' in r['steps'] and '30' in r['steps']
    if text:assert r['issues'] and 'oat' in str(r['issues']).lower()
    else:
        assert any(q in r['ingredients'] for q in ('½','1/2'))
        assert any(q in r['steps'] for q in ('½','1/2','0.5'))
        assert '2 cup' in r['steps'].lower() and '3 tbsp' in r['steps'].lower().replace('tablespoon','tbsp')
    print('PASS', 'disputed oats flagged' if text else 'two photos, step quantities, temperature and time',flush=True)
