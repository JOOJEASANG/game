"""게임에 나오는 글자만 뽑아 글꼴 파일을 만든다. 쓰는 법: python3 tools/fonts.py <fontsource 묶음들이 풀린 폴더>
글꼴은 모두 SIL OFL: East Sea Dokdo, Black Han Sans, Gothic A1 (npm @fontsource)"""
import glob, os, re, sys, tempfile
from fontTools import subset; from fontTools.ttLib import TTFont; from fontTools.merge import Merger
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); SRC = sys.argv[1]; T = set(map(chr, range(32, 127)))
for f in ['index.html', *(f'js/{n}' for n in ('main.js', 'data.js', 'stage.js', 'ai.js'))]: T |= set(re.sub(r'(?m)^\s*//.*$', '', open(f'{ROOT}/{f}').read()))
T = {c for c in T if ord(c) > 31}; os.makedirs(f'{ROOT}/assets/font', exist_ok=True)
for name, pack, w in (('brush', 'east-sea-dokdo', 400), ('black', 'black-han-sans', 400), ('text-500', 'gothic-a1', 500), ('text-800', 'gothic-a1', 800)):
    d = glob.glob(f'{SRC}/fontsource-{pack}-*/package/files')[0]; left = set(T); parts = []; tmp = tempfile.mkdtemp()
    for f in sorted(glob.glob(f'{d}/*-{w}-normal*.woff2')):
        t = TTFont(f); hit = left & {chr(c) for c in t.getBestCmap()}
        if not hit: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG']; s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in hit]); s.subset(t); t.flavor = None; q = f'{tmp}/{len(parts)}.ttf'; t.save(q); parts.append(q); left -= hit
    m = Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0]); m.flavor = 'woff2'; out = f'{ROOT}/assets/font/{name}.woff2'; m.save(out); print(name, len(parts), '조각', os.path.getsize(out) // 1024, 'KB', '없는 글자:', ''.join(sorted(c for c in left if ord(c) > 126)))
