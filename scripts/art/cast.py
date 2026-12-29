"""Everybody in the tunnels: one function per sprite, returning (rig, sheet settings, extra art.json fields)."""
from rig import *

def weeper():
    skin = mat('skin', (.19, .15, .15), (.62, .53, .49), 7, .35, .2); hair = mat('hair', (.012, .01, .01), (.05, .042, .038), 30, .8); wound = mat('wound', (.07, .008, .008), (.2, .03, .025), 14, .5); rag = mat('rag', (.05, .045, .04), (.17, .15, .12), 16, .8)
    r = Rig(sided({'root': (None, (-.1, 0, .8), (-.1, 0, .85)), 'spine': ('root', (-.1, 0, .86), (0, 0, 1.06)), 'chest': ('spine', (0, 0, 1.06), (.22, 0, 1.32)), 'neck': ('chest', (.24, 0, 1.33), (.4, 0, 1.33)), 'head': ('neck', (.42, 0, 1.32), (.62, 0, 1.25)),
        'armU+': ('chest', (.12, .17, 1.25), (.16, .33, .92)), 'armL+': ('armU+', (.16, .33, .92), (.36, .3, .55)), 'hand+': ('armL+', (.38, .29, .5), (.5, .27, .15)),
        'legU+': ('root', (-.1, .09, .78), (.05, .13, .43)), 'legL+': ('legU+', (.05, .13, .43), (-.12, .13, .1)), 'foot+': ('legL+', (-.12, .13, .09), (.1, .14, .02))}))
    P = [(chain([((-.12, 0, .78), .13), ((-.05, 0, .98), .115), ((.08, 0, 1.2), .165), ((.2, 0, 1.32), .13), ((.33, 0, 1.33), .06), ((.42, 0, 1.3), .05)]), ['root', 'spine', 'chest', 'neck'])]
    for i in range(7): P.append((ball((-.19 + i * .055 + (i > 3) * .012 * (i - 3), 0, .9 + i * .075 - (i > 4) * .02 * (i - 4)), .026), ['spine', 'chest']))
    for q, k in ((1, '+'), (-1, '-')):
        P.append((chain([((-.1, q * .09, .78), .1), ((.0, q * .12, .58), .066), ((.05, q * .13, .43), .056), ((-.03, q * .13, .27), .047), ((-.12, q * .13, .1), .034), ((.03, q * .14, .03), .04), ((.1, q * .14, .02), .02)]), ['legU' + k, 'legL' + k, 'foot' + k]))
        P.append((chain([((.08, q * .1, 1.27), .08), ((.12, q * .19, 1.24), .075), ((.15, q * .27, 1.06), .05), ((.16, q * .33, .92), .046), ((.27, q * .32, .72), .04), ((.36, q * .3, .55), .034), ((.42, q * .28, .42), .036)]), ['armU' + k, 'armL' + k, 'hand' + k]))
        for f in range(4): P.append((chain([((.42, q * (.25 + f * .02), .42), .015), ((.49 + f * .012, q * (.215 + f * .035), .29), .012), ((.49, q * (.21 + f * .036), .14), .006)]), ['hand' + k]))
        for i in range(5): P.append((chain([((.0 + i * .045, q * .03, .96 + i * .075), .02), ((.1 + i * .045, q * .145, .93 + i * .07), .017), ((.2 + i * .035, q * .08, .92 + i * .065), .012)]), ['chest']))
    P += [(ball((.5, 0, 1.33), .125, (1.12, .86, 1.05)), ['head']), (ball((.57, 0, 1.225), .066, (1, .82, 1.15)), ['head'])]
    r.add(P, skin, .013)
    r.add([(ball((.613, q * .046, 1.325), .026, (.6, 1, .9)), ['head']) for q in (1, -1)] + [(ball((.625, 0, 1.215), .034, (.55, .8, 1.3)), ['head'])], wound, .008, .002)
    H = [(ball((.485, 0, 1.375), .13, (1.05, .95, .9)), ['head'])]
    for i in range(26):
        t = i / 25 * 2 - 1; y = t * .115; bx = .45 + .1 * (1 - abs(t)); H.append((chain([((bx, y, 1.44), .02), ((bx + .08 * (1 - abs(t) * .6), y * 1.3, 1.3), .013), ((bx + .09 + .03 * sin(i * 2.1), y * 1.4, 1.08 - .12 * sin(i * 1.7)), .005)]), ['head']))
    r.add(H, hair, .008, .004, .03)
    R = []
    for i in range(14):  # a torn cloth round the hips
        a = i / 14 * 2 * pi; x, y = -.1 + .15 * cos(a), .16 * sin(a); R.append((chain([((x, y, .86), .035), ((x * 1.1 + .01, y * 1.1, .7), .03), ((x * 1.15 + .02, y * 1.15, .52 - .1 * sin(i * 2.3)), .012)]), ['root', 'legU+' if y > 0 else 'legU-']))
    r.add(R, rag, .012, .008, .05)
    def walk(t):  # one leg strides, the other drags; knuckles hang and trail
        p = t * 2 * pi; g = sin(p)
        return {'root': (.05 * cos(p * 2), .07 * g, .1 * g), 'spine': (-.08 - .05 * cos(2 * p), -.05 * g, -.1 * g), 'neck': (.12 * sin(p + 1), .12 * g, 0), 'head': (-.1 * cos(p), .2 * sin(p + .6), .1 * g),
            'legU+': (.5 * g, 0, 0), 'legL+': (-.75 * max(0, cos(p)), 0, 0), 'foot+': (-.2 * g + .3 * max(0, cos(p)), 0, 0), 'legU-': (-.38 * g - .05, 0, 0), 'legL-': (-.4 * max(0, -cos(p)) - .1, 0, 0), 'foot-': (.2 * g, 0, 0),
            'armU+': (-.38 * g, .1, 0), 'armL+': (.2 + .15 * sin(p - 1), 0, 0), 'hand+': (.2 * sin(p - 2), 0, 0), 'armU-': (.42 * g + .1, -.1, 0), 'armL-': (.25 - .15 * sin(p - 1), 0, 0), 'hand-': (-.2 * sin(p - 2), 0, 0)}
    def freeze(t):  # held by the light, arms half raised, twitching
        i = round(t * 6); tw = [0, .28, -.16, .05, -.34, .12][i % 6]; k = [0, .5, 1, .3, -.6, .8][i % 6] * .05
        return {'spine': (.12 + k * .5, 0, 0), 'neck': (.1, tw * .5, tw * .6), 'head': (.1 + k, tw, tw * .5), 'armU+': (.55 + k, .28, 0), 'armL+': (.95 - k, 0, 0), 'hand+': (.4 + k * 3, 0, 0), 'armU-': (.4 - k, -.32, 0), 'armL-': (1.15 + k, 0, 0), 'hand-': (.5 - k * 3, 0, 0), 'legU+': (.15, 0, 0), 'legL-': (-.12, 0, 0)}
    def lunge(t):
        e = min(1, t * 1.6); b = sin(min(1, t * 1.25) * pi)
        return {'root': (-.12 * e, 0, 0), 'spine': (-.35 * e, 0, 0), 'neck': (.35 * e, 0, 0), 'head': (.5 * e, .15 * b, 0), 'legU+': (.75 * e, 0, 0), 'legL+': (-.3 * e, 0, 0), 'legU-': (-.65 * e, 0, 0), 'legL-': (-.2 * e, 0, 0),
            'armU+': (1.5 * e, .35 * (1 - e), 0), 'armL+': (.55 * e + .5 * b, 0, 0), 'hand+': (.7 * b, 0, 0), 'armU-': (1.35 * e, -.35 * (1 - e), 0), 'armL-': (.6 * e + .4 * b, 0, 0), 'hand-': (.7 * b, 0, 0)}
    return r, dict(px=192, units=2.4, anims={'freeze': (6, 5, freeze, 8), 'walk': (10, 9, walk, 8, 1.6), 'lunge': (6, 14, lunge, 8)}), {'eyes': [.61, .046, 1.33]}

def survivor(kind=None, build='m', parts=False):
    """kind: chunk (after a monster has bitten), swim, sneak (crouched, torch at the ground) or chunk-sneak. build: 'm' or 'f', two builds on one skeleton, so hair and hats fit both.
    The head is smooth and bare: eyes, hair, beard and hats are separate sheets (render-heads.py) laid over it, so the player
    can choose them and the Likeness can go without a face. parts: return those as well."""
    f = build == 'f'; hurt = bool(kind) and kind.startswith('chunk')
    coat = mat('coat', (.10, .105, .08), (.27, .25, .17), 13, .5); trousers = mat('trousers', (.05, .055, .065), (.13, .14, .16), 16, .5); boots = mat('boots', (.035, .025, .02), (.11, .075, .05), 14, .5); face = mat('face', (.52, .36, .28), (.66, .46, .36), 9, .12, tone=True)
    pack = mat('pack', (.13, .07, .035), (.3, .17, .09), 15, .6); strap = mat('strap', (.03, .022, .016), (.08, .055, .035), 20, .4); metal = mat('metal', (.05, .05, .055), (.14, .14, .15), 20, .2); lamp = mat('lamp', (1, .9, .7), (1, .95, .8), 1, 0, 0, (1, .85, .55))
    r = Rig(sided({'root': (None, (0, 0, .78), (0, 0, .84)), 'spine': ('root', (0, 0, .85), (.01, 0, 1.08)), 'chest': ('spine', (.01, 0, 1.08), (.02, 0, 1.28)), 'head': ('chest', (.02, 0, 1.34), (.04, 0, 1.55)),
        'legU+': ('root', (0, .085, .76), (.02, .095, .43)), 'legL+': ('legU+', (.02, .095, .43), (-.02, .1, .1)), 'foot+': ('legL+', (-.02, .1, .09), (.13, .11, .04)),
        'armU+': ('chest', (.01, .19, 1.25), (-.01, .25, .98)), 'armL+': ('armU+', (-.01, .25, .98), (.1, .24, .76)),
        'armU-': ('chest', (.01, -.19, 1.25), (.02, -.25, 1.0)), 'armL-': ('armU-', (.02, -.25, 1.0), (.3, -.17, .98))}))
    S, Wa, Hi, A = (.86, .72, 1.04, .8) if f else (1, 1, 1, 1)  # shoulders, waist, hips and thickness of the arms
    C = [(chain([((0, 0, .8), (.17 * Hi, .21 * Hi)), ((0, 0, .95), (.15 * Wa, .19 * Wa)), ((.01, 0, 1.12), (.17 * (S + .06 * f), .22 * S)), ((.01, 0, 1.25), (.13, .19 * S)), ((.02, 0, 1.33), .09)]), ['root', 'spine', 'chest'])]
    for i in range(16):  # skirt of the coat, in folds
        a = i / 16 * 2 * pi; x, y = .15 * cos(a), .19 * sin(a); k = 1.12 + .1 * (i % 2); w = .82 if f else .9; C.append((chain([((x * w, y * w, .9), .06), ((x * k * Hi, y * k * Hi, .7), .058), ((x * k * 1.12 * Hi, y * k * 1.08 * Hi, .53), .045)]), ['root', 'legU+' if y > 0 else 'legU-']))
    C += [(chain([((.0, .15 * S, 1.26), .095 * A), ((.0, .22 * (S + .06 * f), 1.18), .082 * A), ((-.01, .25 if f else .26, .98), .07 * A), ((.05, .25, .86), .062 * A), ((.09, .243, .79), .06 * A)]), ['armU+', 'armL+']), (chain([((.0, -.15 * S, 1.26), .095 * A), ((.01, -.22 * (S + .06 * f), 1.18), .082 * A), ((.03, -.25, 1.0), .072 * A), ((.16, -.21, .985), .064 * A), ((.25, -.185, .98), .06 * A)]), ['armU-', 'armL-'])]
    C += [(chain([((.11 * cos(a), .125 * sin(a) * S, 1.31 + .02 * cos(a)), .05) for a in [i / 10 * 2 * pi for i in range(11)]]), ['chest'])]  # hood, down, round the neck
    C += [(ball((-.12, 0, 1.3), .1, (.8, 1.25 * S, .75)), ['chest'])]
    r.add(C, coat, .013, .008, .06, 3)
    r.add([(chain([((0, q * .085, .78), .1), ((.02, q * .095, .5), .075)] + [((.02, q * .095, .4), .07), ((0, q * .1, .22), .062)]), ['legU' + k, 'legL' + k]) for q, k in ((1, '+'), (-1, '-'))], trousers, .013, .006)
    r.add([(chain([((0, q * .1, .26), .068), ((-.02, q * .1, .12), .062), ((.0, q * .1, .06), .062), ((.1, q * .11, .045), .055), ((.15, q * .112, .035), .035)]), ['legL' + k, 'foot' + k]) for q, k in ((1, '+'), (-1, '-'))], boots, .011, .004)
    jaw = .88 if f else 1
    r.add([(ball((.045, 0, 1.47), .098, (1, .86, 1.2)), ['head']), (ball((.075, 0, 1.395), .055 * jaw, (1, .95, .9)), ['head']), (ball((.015, 0, 1.5), .1, (.98, .9, 1.06)), ['head']), (chain([((.02, 0, 1.3), .055 * jaw), ((.03, 0, 1.42), .055 * jaw)]), ['head']), (ball((.12, .235, .74), .045, (1.2, .8, 1)), ['armL+']), (ball((.31, -.165, .98), .048, (1.2, .9, 1)), ['armL-'])], face, .009, .002)
    r.add([(ball((-.235, 0, 1.08), .16, (.68, 1.05 * (S + .05 * f), 1.25)), ['chest']), (ball((-.3, 0, .99), .1, (.7, 1.2 * (S + .05 * f), .8)), ['chest']), (chain([((-.23, -.17 * S, 1.3), .05), ((-.23, .17 * S, 1.3), .05)]), ['chest'])], pack, .013, .006, .05)
    r.add([(chain([((-.14, q * .11, 1.31), .022), ((.03, q * .13 * S, 1.36), .022), ((.16, q * .125 * S, 1.22), .022), ((.15, q * .15 * S, 1.05), .022), ((-.05, q * .2 * (Wa + .1 * f), .95), .022)]), ['chest']) for q in (1, -1)] + [(chain([((.18 * cos(a) * (.9 if f else 1), .215 * sin(a) * (.9 if f else 1), .84 if not f else .88), .024) for a in [i / 12 * 2 * pi for i in range(13)]]), ['root'])], strap, .009, .002)
    r.add([(tube((.27, -.165, .985), (.44, -.165, .985), .027), ['armL-']), (tube((.43, -.165, .985), (.48, -.165, .985), .04), ['armL-'])], metal, 0)
    r.add([(tube((.479, -.165, .985), (.486, -.165, .985), .034), ['armL-'])], lamp, 0)
    if hurt:  # what the monster left
        gore = mat('gore', (.09, .004, .005), (.36, .03, .028), 16, .7); bone = mat('bone', (.55, .46, .36), (.8, .72, .6), 14, .2); o = -.025 * f
        r.add([(ball((-.03, .17 + o, 1.24), .1, (1.1, .8, 1.1)), ['chest']), (ball((-.06, .19 + o, 1.1), .075, (1, .7, 1.5)), ['chest', 'spine'])] + [(chain([((-.05 + .03 * i, .21 + o, 1.12), .022), ((-.05 + .035 * i, .215 + o, .93 - .05 * (i % 2)), .006)]), ['spine']) for i in range(4)], gore, .009, .012, .03, 2); r.add([(chain([((-.12, .2 + o, 1.24 - .06 * i), .011), ((-.03, .262 + o, 1.23 - .06 * i), .012), ((.05, .235 + o, 1.21 - .06 * i), .01)]), ['chest']) for i in range(3)], bone, 0)
    own = len(r.parts); r.heads = {}
    if parts:  # one sheet each. Hair, beard and hats are pale, so any colour can be laid on them
        pale = mat('pale', (.34, .34, .34), (.74, .74, .74), 40, .8, tone=True); wool = mat('wool', (.36, .36, .36), (.72, .72, .72), 46, .9, tone=True); cloth = mat('cloth', (.45, .45, .45), (.66, .66, .66), 18, .35, tone=True); dark = mat('dark', (.02, .014, .012), (.035, .022, .02), 9, .1)
        scalp = lambda: [(ball((.012, 0, 1.522), .108, (1.06, .96, .82)), ['head']), (ball((-.035, 0, 1.46), .1, (.86, .96, 1.1)), ['head'])]
        def part(name, shapes, m, *a): r.add(shapes, m, *a); r.heads.setdefault(name, []).append(r.parts[-1][0])
        part('face', [(ball((.139, q * .034, 1.482), .0108, (.7, 1, 1.15)), ['head']) for q in (1, -1)] + [(chain([((.139, q * .016, 1.512), .006), ((.13, q * .054, 1.514), .005)]), ['head']) for q in (1, -1)], dark, 0)
        part('short', scalp() + [(ball((.03 * i, .05 * sin(i * 2.4), 1.582), .032), ['head']) for i in range(-3, 4)], pale, .009, .008, .03, 2)
        part('long', scalp() + [(chain([((.075 - .02 * abs(i), q * (.05 + .012 * i), 1.585), .035), ((.05 - .035 * i, q * .1, 1.47), .033), ((.035 - .045 * i, q * (.115 - .006 * i), 1.33), .032), ((.06 - .05 * i, q * (.118 - .012 * i), 1.2 + .02 * (i % 2)), .016)]), ['head']) for q in (1, -1) for i in range(5)], pale, .009, .007, .03, 2)
        part('tied', scalp() + [(ball((-.135, 0, 1.535), .05, (1, 1, 1)), ['head']), (chain([((-.13, 0, 1.53), .032), ((-.185, .008, 1.45), .036), ((-.2, -.006, 1.34), .028), ((-.19, .004, 1.25), .01)]), ['head'])], pale, .009, .006, .03, 2)
        part('beard', [(ball((.088, 0, 1.385), .062, (1, 1.02, 1.02)), ['head']), (ball((.095, 0, 1.345), .046, (.95, 1.05, 1.15)), ['head'])] + [(chain([((.02, q * .083, 1.475), .02), ((.055, q * .078, 1.415), .028), ((.1, q * .045, 1.38), .034)]), ['head']) for q in (1, -1)] + [(chain([((.132, q * .006, 1.436), .012), ((.118, q * .04, 1.418), .014)]), ['head']) for q in (1, -1)], pale, .008, .006, .025, 2)
        part('beanie', [(ball((.008, 0, 1.55), .125, (1.04, .96, .86)), ['head']), (chain([((.012 + .118 * cos(a), .108 * sin(a), 1.528 + .012 * cos(a)), .027) for a in [i / 14 * 2 * pi for i in range(15)]]), ['head']), (ball((-.02, 0, 1.668), .032), ['head'])], wool, .008, .004, .02, 2)
        part('cap', [(ball((.005, 0, 1.548), .122, (1.04, .97, .74)), ['head']), (chain([((.1, 0, 1.545), (.075, .02)), ((.165, 0, 1.54), (.07, .012)), ((.2, 0, 1.53), (.045, .008))]), ['head']), (ball((.0, 0, 1.64), .014), ['head'])], cloth, .007, .002, .05, 3)
    r.own = own
    def gait(t, k, lean):
        p = t * 2 * pi; g = sin(p); c = cos(p)
        limp = {'spine': (-lean * .5 - .14, -.1, 0), 'armU+': (.3, -.1, 0), 'armL+': (1.1, 0, 0)} if hurt else {}
        return {'root': (-lean * .3, .03 * g, .1 * k * g), 'spine': (-lean * .5, 0, -.12 * k * g), 'chest': (-lean * .3, 0, -.08 * k * g), 'head': (lean * .7, 0, .05 * g), 'legU+': (.95 * k * g + .08, 0, 0), 'legL+': (-1.5 * k * max(0, c) - .12, 0, 0), 'foot+': (.25 * k * -g, 0, 0),
            'legU-': (-.95 * k * g + .08, 0, 0), 'legL-': (-1.5 * k * max(0, -c) - .12, 0, 0), 'foot-': (.25 * k * g, 0, 0), 'armU+': (-1. * k * g, .05, 0), 'armL+': (.5 * k + .3 * k * max(0, -g), 0, 0), 'armU-': (.12 * k * g, 0, 0), 'armL-': (lean * .8, 0, -.05 * g), **limp}
    def idle(t): b = sin(t * 2 * pi); return {'spine': (.012 * b - .04, 0, 0), 'chest': (.03 * b - .05, 0, 0), 'head': (-.02 * b + .05, 0, 0), 'armU+': (-.04 * b, .03 + .02 * b, 0), 'armL+': (.12, 0, 0), 'legU+': (.09, .03, 0), 'legL+': (-.14, 0, 0), 'legU-': (-.06, -.03, 0), 'legL-': (-.1, 0, 0)}
    def shove(t):  # off the back foot, both arms out
        b = sin((t * .78 + .16) * pi); return {'root': (-.16 * b, 0, 0), 'spine': (-.24 * b, 0, .16 * b), 'chest': (-.1 * b, 0, .12 * b), 'head': (.3 * b, 0, -.2 * b), 'armU+': (1.62 * b, .02, 0), 'armL+': (.18 * b, 0, 0), 'armU-': (.75 * b, 0, 0), 'armL-': (-.55 * b, 0, 0), 'legU+': (.62 * b, 0, 0), 'legL+': (-.42 * b, 0, 0), 'legU-': (-.42 * b, 0, 0), 'legL-': (-.16 * b, 0, 0)}
    def swim(t):  # face down, torch ahead, one arm pulling
        p = t * 2 * pi; g = sin(p); return {'_z': -.22 + .03 * g, 'root': (-1.22, .1 * sin(p + 1), .08 * g), 'spine': (.12, 0, 0), 'chest': (.14, 0, 0), 'head': (.62, 0, 0), 'legU+': (.34 * sin(2 * p) - .04, .06, 0), 'legL+': (-.3 - .22 * sin(2 * p + 1), 0, 0), 'foot+': (-.7, 0, 0), 'legU-': (-.34 * sin(2 * p) - .04, -.06, 0), 'legL-': (-.3 + .22 * sin(2 * p + 1), 0, 0), 'foot-': (-.7, 0, 0), 'armU+': (1.5 + 1.15 * cos(p), .35 + .3 * sin(p), 0), 'armL+': (.25 + .3 * max(0, sin(p)), 0, 0), 'armU-': (1.35, -.12, 0), 'armL-': (.05, 0, 0)}
    def fall(t):
        e = t * t * (3 - 2 * t); k = min(1, t * 2.2)
        return {'root': (-1.35 * e, .25 * e, .3 * e), 'spine': (-.3 * k * (1 - e), 0, 0), 'chest': (-.2 * k * (1 - e), .1, 0), 'head': (-.4 * k + .7 * e, .3 * e, 0), 'legU+': (.9 * k * (1 - e) + .15 * e, 0, 0), 'legL+': (-1.5 * k * (1 - e) - .5 * e, 0, 0), 'legU-': (.6 * k * (1 - e) - .1 * e, 0, 0), 'legL-': (-1.4 * k * (1 - e) - .1 * e, 0, 0), 'armU+': (1.6 * e, .6 * e, 0), 'armL+': (.5 * k, 0, 0), 'armU-': (1.2 * e, -.5 * e, 0), 'armL-': (-.5 * k, 0, 0)}
    def low(t, k):  # sneaking: knees bent, back over them, head up to look ahead, the torch hand hanging so the beam meets the ground. k: how long the stride is, 0 = stopped
        p = t * 2 * pi; g = sin(p) * k; c = cos(p); b = sin(p) * (1 - k); step = lambda v: max(0, v) * k
        wound = {'spine': (-.62, -.12, 0), 'armU+': (.75, -.1, 0), 'armL+': (1.15, 0, 0)} if hurt else {}
        return {'root': (-.14, .03 * g, .06 * g), 'spine': (-.46 + .012 * b, 0, -.07 * g), 'chest': (-.24 + .025 * b, 0, -.05 * g), 'head': (.66 - .015 * b, 0, .04 * g),
            'legU+': (1.02 + .42 * g, .04, 0), 'legL+': (-1.62 - .5 * step(c), 0, 0), 'foot+': (.62 - .12 * g, 0, 0), 'legU-': (.72 - .42 * g, -.04, 0), 'legL-': (-1.5 - .5 * step(-c), 0, 0), 'foot-': (.78 + .12 * g, 0, 0),
            'armU+': (.44 - .26 * g, .07, 0), 'armL+': (.85, 0, 0), 'armU-': (.5 + .04 * g, -.04, 0), 'armL-': (-.22, 0, 0), **wound}
    if kind and kind.endswith('sneak'): return r, dict(px=160, units=2.1, anims={'crouch': (6, 1.6, lambda t: low(t, 0), 16), 'sneak': (10, 9, lambda t: low(t, 1), 16, 1.15)}), {'lamp': [.57, -.17, .43]}
    if kind == 'swim': return r, dict(px=160, units=2.1, anims={'swim': (8, 8, swim, 16, 1.6)}), {'lamp': [.78, -.17, .72]}
    n = 2 if kind else 4
    return r, dict(px=160, units=2.1, anims={'idle': (n, 1.6, idle, 16), 'walk': (8 if kind else 10, 13, lambda t: gait(t, .5, .1), 16, 1.9), 'run': (8, 15, lambda t: gait(t, .85, .4), 16, 2.7), 'shove': (5, 17, shove, 8), 'fall': (6, 9, fall, 8)}), {'lamp': [.48, -.165, .985]}

# ---- helpers for the rest of the cast ----
SIDES = ((1, '+'), (-1, '-'))
def loop3(n, amp, k=1):  # n phase-shifted sine waves, for tails, tendrils and hems
    return lambda t, i: amp * sin((t * k + i / n) * 2 * pi)
def ease(t): return t * t * (3 - 2 * t)
def snap(t): return sin(min(1, t * 1.25) * pi)  # out and back, for bites

def hound():
    flesh = mat('flesh', (.075, .022, .018), (.34, .145, .105), 9, .55, .15); hide = mat('hide', (.05, .035, .03), (.2, .13, .1), 22, .7); bone = mat('bone', (.45, .38, .27), (.75, .68, .52), 18, .3); gum = mat('gum', (.1, .01, .012), (.3, .04, .04), 14, .3)
    r = Rig(sided({'root': (None, (-.1, 0, .58), (.1, 0, .58)), 'hips': ('root', (-.25, 0, .6), (-.45, 0, .58)), 'chest': ('root', (.08, 0, .6), (.34, 0, .62)), 'neck': ('chest', (.34, 0, .66), (.52, 0, .74)), 'head': ('neck', (.54, 0, .74), (.86, 0, .64)), 'jaw': ('head', (.58, 0, .66), (.84, 0, .54)),
        'fU+': ('chest', (.27, .13, .58), (.2, .17, .32)), 'fL+': ('fU+', (.2, .17, .32), (.3, .17, .03)), 'bU+': ('hips', (-.38, .12, .58), (-.26, .16, .35)), 'bL+': ('bU+', (-.26, .16, .35), (-.5, .16, .2)), 'bF+': ('bL+', (-.5, .16, .2), (-.38, .16, .02)),
        't1': ('hips', (-.48, 0, .62), (-.72, 0, .55)), 't2': ('t1', (-.72, 0, .55), (-1., 0, .5))}))
    P = [(chain([((-.46, 0, .6), .1), ((-.28, 0, .62), .115), ((-.08, 0, .6), .1), ((.12, 0, .58), .15), ((.3, 0, .6), .165), ((.4, 0, .67), .1), ((.52, 0, .74), .085)]), ['hips', 'root', 'chest', 'neck']),
         (chain([((.5, 0, .76), .09), ((.62, 0, .75), .1), ((.74, 0, .695), .066), ((.88, 0, .655), .045)]), ['head']), (chain([((.56, 0, .67), .055), ((.7, 0, .6), .042), ((.84, 0, .555), .026)]), ['jaw']),
         (chain([((-.46, 0, .62), .05), ((-.72, 0, .56), .03), ((-1., 0, .5), .012)]), ['t1', 't2'])]
    for q, k in SIDES:
        P += [(chain([((.27, q * .11, .6), .1), ((.22, q * .16, .42), .066), ((.2, q * .17, .32), .046), ((.25, q * .17, .17), .035), ((.29, q * .17, .05), .036), ((.37, q * .17, .025), .03)]), ['fU' + k, 'fL' + k]),
              (chain([((-.38, q * .1, .6), .12), ((-.29, q * .15, .43), .075), ((-.27, q * .16, .35), .05), ((-.42, q * .16, .25), .036), ((-.5, q * .16, .19), .034), ((-.43, q * .16, .08), .03), ((-.33, q * .16, .025), .032)]), ['bU' + k, 'bL' + k, 'bF' + k])]
        for i in range(6): P.append((chain([((.27 - i * .075, q * .05, .74 - i * .012), .018), ((.29 - i * .075, q * .165, .62), .017), ((.25 - i * .07, q * .11, .46 + i * .012), .012)]), ['chest', 'root']))
    r.add(P, flesh, .012, .009, .06)
    r.add([(ball((-.42 + i * .085, 0, .72 - .02 * sin(i) + (.03 if i > 7 else 0)), .034, (1, .8, 1.5)), ['hips', 'root', 'chest', 'neck']) for i in range(12)] + [(ball((.16 - i * .1, 0, .685), .1, (1.1, .95, .45)), ['root', 'chest', 'hips']) for i in range(6)], hide, .01, .012, .03)
    r.add([(chain([((x, q * .045, .655), .013), ((x + .012, q * .05, .585), .003)]), ['head']) for x in (.68, .73, .78, .83, .87) for q in (1, -1)] + [(chain([((x, q * .035, .6), .011), ((x + .01, q * .04, .66), .003)]), ['jaw']) for x in (.68, .74, .8) for q in (1, -1)] +
          [(chain([((.37 + o, q * (.17 + i), .03), .012), ((.43 + o, q * (.17 + i), .005), .003)]), ['fL' + k]) for q, k in SIDES for o, i in ((0, -.03), (.01, 0), (0, .03))], bone, 0)
    r.add([(ball((.68, 0, .645), .05, (1.9, .7, .35)), ['jaw'])] + [(ball((.63, q * .078, .77), .02, (1.2, .5, .7)), ['head']) for q in (1, -1)], gum, .008, .002)
    def walk(t):  # a lope: hind pair, then front pair
        p = t * 2 * pi
        d = {'root': (.07 * sin(p), 0, 0), 'hips': (.12 * sin(p + 1), 0, 0), 'chest': (.1 * sin(p + 2.4), 0, 0), 'neck': (-.12 + .1 * sin(p + .5), .0, 0), 'head': (-.18 + .08 * sin(p + 1), 0, 0), 'jaw': (-.1 - .08 * sin(p), 0, 0), 't1': (.2 * sin(p + 2), 0, .1 * sin(p)), 't2': (.3 * sin(p + 1), 0, .16 * sin(p - 1))}
        for k, o in (('+', 0), ('-', .7)):
            a = p + o; d['fU' + k] = (.6 * sin(a), 0, 0); d['fL' + k] = (-.8 * max(0, cos(a)) - .05, 0, 0); b = a + 2.7; d['bU' + k] = (.55 * sin(b), 0, 0); d['bL' + k] = (.35 * max(0, cos(b)), 0, 0); d['bF' + k] = (-.5 * max(0, cos(b)), 0, 0)
        return d
    def sniff(t):  # listening: the head swings, the nose works
        p = t * 2 * pi; return {'neck': (-.1 + .06 * sin(p), 0, .3 * sin(p)), 'head': (-.16 + .1 * sin(2 * p), .12 * sin(p), .3 * sin(p)), 'jaw': (-.06 * (1 + sin(p * 2)), 0, 0), 'chest': (.02 * sin(p), 0, 0), 't1': (.1, 0, .16 * sin(p)), 't2': (0, 0, .2 * sin(p - 1)), 'fU+': (.12, 0, 0), 'fL+': (-.18, 0, 0)}
    def lunge(t):
        e, b = ease(min(1, t * 1.5)), snap(t); return {'root': (.32 * e, 0, 0), 'neck': (.18 * e, 0, 0), 'head': (.1 * e, .25 * b, 0), 'jaw': (-.75 * b - .1, 0, 0), 'fU+': (.9 * e, .15, 0), 'fL+': (.1 * e, 0, 0), 'fU-': (.75 * e, -.15, 0), 'fL-': (.05 * e, 0, 0), 'bU+': (-.55 * e, 0, 0), 'bU-': (-.65 * e, 0, 0), 'bL+': (-.2 * e, 0, 0), 't1': (-.4 * e, 0, 0)}
    return r, dict(px=160, units=2.2, anims={'freeze': (4, 3, sniff, 8), 'walk': (8, 11, walk, 8, 2.1), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.66, .08, .8], 'throat': [.8, 0, .66]}

def moth():
    fur = mat('fur', (.3, .27, .2), (.82, .78, .64), 28, 1.); wing = mat('wing', (.24, .17, .1), (.72, .62, .42), 9, .3); spot = mat('spot', (.02, .012, .01), (.12, .05, .03), 20, .1); eye = mat('eye', (.02, .015, .01), (.05, .03, .02), 20, .1); leg = mat('leg', (.1, .07, .05), (.24, .17, .11), 30, .3)
    r = Rig(sided({'root': (None, (-.2, 0, 1.), (.1, 0, 1.)), 'tail': ('root', (-.1, 0, 1.), (-.36, 0, .94)), 'head': ('root', (.14, 0, 1.02), (.26, 0, 1.03)), 'ant+': ('head', (.24, .03, 1.07), (.42, .16, 1.2)), 'fore+': ('root', (.06, .05, 1.04), (.2, .7, 1.04)), 'hind+': ('root', (-.06, .05, 1.02), (-.3, .5, 1.02)), 'legs+': ('root', (.02, .04, .92), (.02, .12, .7))}))
    r.add([(chain([((-.36, 0, .93), .03), ((-.24, 0, .97), .075), ((-.1, 0, 1.), .09), ((.05, 0, 1.02), .105), ((.14, 0, 1.03), .07)]), ['tail', 'root']), (ball((.2, 0, 1.03), .07), ['head'])] + [(ball((.02 + .05 * cos(a), .07 * sin(a), 1.05 + .03 * sin(2 * a)), .06), ['root']) for a in [i * .9 for i in range(7)]], fur, .009, .016, .02, 2)
    F = [(.1, .04), (.2, .3), (.3, .62), (.27, .74), (.12, .7), (-.04, .5), (-.08, .24), (-.04, .04)]; B = [(-.02, .04), (-.02, .3), (-.1, .5), (-.24, .56), (-.38, .44), (-.4, .24), (-.24, .08)]
    r.add([(film([(x, q * y, 1.045) for x, y in F]), ['fore' + k]) for q, k in SIDES] + [(film([(x, q * y, 1.02) for x, y in B]), ['hind' + k]) for q, k in SIDES], wing, 0)
    disc = lambda x, y, z, s: [(x + s * cos(a), y + s * .8 * sin(a), z) for a in [i / 12 * 2 * pi for i in range(12)]]
    r.add([(film([(x, y * q, z) for x, y, z in disc(.13, .52, 1.045 + o, .075)]), ['fore' + k]) for q, k in SIDES for o in (.006, -.006)] + [(film([(x, y * q, z) for x, y, z in disc(-.25, .36, 1.02 + o, .06)]), ['hind' + k]) for q, k in SIDES for o in (.006, -.006)], spot, 0)
    r.add([(ball((.235, q * .045, 1.045), .035), ['head']) for q in (1, -1)], eye, 0)
    r.add([(chain([((.24, q * .025, 1.08), .009), ((.34, q * .1, 1.18), .012), ((.42, q * .17, 1.2), .005)]), ['ant' + k]) for q, k in SIDES] + [(chain([((.08 - .07 * i, q * .04, .95), .01), ((.1 - .08 * i, q * .13, .85), .008), ((.1 - .1 * i, q * .1, .72), .004)]), ['legs' + k]) for q, k in SIDES for i in range(3)], leg, 0)
    def fly(t):
        p = t * 2 * pi; w = .15 + .95 * sin(p); return {'_z': -.12 - .06 * cos(p), 'root': (.12, 0, 0), 'tail': (.15 * sin(p + 1), 0, 0), 'fore+': (0, w, 0), 'fore-': (0, -w, 0), 'hind+': (0, .15 + .8 * sin(p - .6), 0), 'hind-': (0, -.15 - .8 * sin(p - .6), 0), 'ant+': (.1 * sin(p), 0, 0), 'ant-': (.1 * sin(p), 0, 0), 'legs+': (.1 * sin(p + 2), 0, 0), 'legs-': (.1 * sin(p + 2), 0, 0)}
    return r, dict(px=136, units=2.1, anims={'fly': (8, 26, fly, 8)}), {'eyes': [.25, .05, .93]}

def shade():
    smoke = mat('smoke', (.014, .011, .02), (.115, .092, .15), 7, .9); skin = mat('claw', (.07, .06, .08), (.34, .29, .37), 16, .5); void = mat('void', (.004, .003, .008), (.012, .008, .02), 9, .1)
    N = 9; J = {'root': (None, (0, 0, 1.), (0, 0, 1.05)), 'spine': ('root', (0, 0, 1.05), (.06, 0, 1.34)), 'head': ('spine', (.08, 0, 1.4), (.16, 0, 1.6)), 'armU+': ('spine', (.05, .2, 1.32), (.16, .36, 1.06)), 'armL+': ('armU+', (.16, .36, 1.06), (.46, .3, .92)), 'hand+': ('armL+', (.46, .3, .92), (.7, .26, .8))}
    J = sided(J)
    for i in range(N): a = i / N * 2 * pi; J[f'c{i}'] = ('root', (.15 * cos(a), .17 * sin(a), .95), (.26 * cos(a) - .04, .28 * sin(a), .15))
    r = Rig(J); P = [(chain([((0, 0, .92), .19), ((.01, 0, 1.12), .15), ((.05, 0, 1.3), (.13, .21)), ((.08, 0, 1.42), .08)]), ['root', 'spine'])]
    for i in range(N):
        a = i / N * 2 * pi; c, s = cos(a), sin(a)
        for k in range(3): b = a + (k - 1) * .24; C, S = cos(b), sin(b); P.append((chain([((.14 * C, .16 * S, 1.0), .055), ((.2 * C - .01, .22 * S, .65), .058), ((.25 * C - .04, .27 * S, .32 + .06 * k), .034), ((.3 * C - .1, .3 * S, .06 + .1 * abs(sin(i * 2.3 + k))), .006)]), [f'c{i}']))
    P += [(chain([((.02, q * .16, 1.33), .075), ((.1, q * .28, 1.2), .06), ((.16, q * .36, 1.06), .05), ((.3, q * .34, .97), .06), ((.4, q * .31, .85), .02)]), ['armU' + k, 'armL' + k]) for q, k in SIDES]
    P += [(ball((.1, 0, 1.56), .135, (1.05, .95, 1.2)), ['head']), (chain([((.02, 0, 1.66), .1), ((-.1, 0, 1.6), .06), ((-.24, 0, 1.46), .015)]), ['head', 'spine'])]
    r.add(P, smoke, .013, .016, .05, 3); r.add([(ball((.17, 0, 1.55), .1, (.75, .82, 1.15)), ['head'])], void, 0)
    r.add([(chain([((.44, q * (.28 + f * .022), .93), .018), ((.58 + .02 * f, q * (.23 + f * .04), .9), .012), ((.74, q * (.22 + f * .045), .78), .003)]), ['hand' + k]) for q, k in SIDES for f in range(4)], skin, .007, .002, .02)
    def hem(d, t, k, back=0):
        for i in range(N): a = i / N * 2 * pi; w = .1 + k * sin((t + i * .37) * 2 * pi); d[f'c{i}'] = (w * cos(a) - back, w * sin(a), 0)
        return d
    def walk(t): p = t * 2 * pi; return hem({'_z': .03 * sin(p), 'root': (-.12, .03 * sin(p), 0), 'spine': (-.16, 0, .06 * sin(p)), 'head': (.12, .06 * sin(p), 0), 'armU+': (.3 + .1 * sin(p), 0, 0), 'armU-': (.3 - .1 * sin(p), 0, 0), 'hand+': (.2 * sin(p), 0, 0), 'hand-': (-.2 * sin(p), 0, 0)}, t, .13, .28)
    def idle(t): p = t * 2 * pi; return hem({'_z': .03 * sin(p), 'spine': (.05 + .03 * sin(p), 0, 0), 'head': (-.05, .1 * sin(p), 0), 'armU+': (.05, .15, 0), 'armU-': (.05, -.15, 0), 'armL+': (.3 + .1 * sin(p), 0, 0), 'armL-': (.3 - .1 * sin(p), 0, 0)}, t, .09)
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return hem({'_z': .12 * e, 'root': (-.3 * e, 0, 0), 'spine': (-.25 * e, 0, 0), 'head': (.4 * e, 0, 0), 'armU+': (1.7 * e, .5 * (1 - e) + .2, 0), 'armU-': (1.7 * e, -.5 * (1 - e) - .2, 0), 'armL+': (.4 * b, 0, 0), 'armL-': (.4 * b, 0, 0), 'hand+': (-.9 * b, 0, 0), 'hand-': (-.9 * b, 0, 0)}, t, .15, .5 * e)
    return r, dict(px=160, units=2.3, anims={'freeze': (4, 4, idle, 8), 'walk': (8, 8, walk, 8, 1.3), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.24, .045, 1.57]}

def wick():
    wax = mat('wax', (.32, .4, .46), (.72, .8, .84), 8, .4, .3); dark = mat('hollow', (.01, .015, .02), (.03, .05, .07), 9, .1); cord = mat('cord', (.02, .02, .02), (.08, .07, .06), 40, .6)
    N = 7; J = {'root': (None, (0, 0, .9), (0, 0, 1.0)), 'head': ('root', (0, 0, 1.0), (.03, 0, 1.2))}
    for i in range(N): a = i / N * 2 * pi; J[f'd{i}'] = ('root', (.08 * cos(a), .08 * sin(a), .8), (.09 * cos(a), .09 * sin(a), .35))
    r = Rig(J); P = [(chain([((0, 0, .72), .07), ((0, 0, .86), .1), ((0, 0, .98), .075), ((.01, 0, 1.12), .115), ((.0, 0, 1.24), .085), ((0, 0, 1.31), .03)]), ['root', 'head'])]
    for i in range(N): a = i / N * 2 * pi; C, S = cos(a), sin(a); z = .3 + .18 * abs(sin(i * 1.9)); P.append((chain([((.07 * C, .07 * S, .86), .035), ((.1 * C, .1 * S, .66), .022), ((.1 * C, .1 * S, (.66 + z) / 2), .012), ((.09 * C, .09 * S, z), .016)]), [f'd{i}']))
    for i in range(5): a = i * 1.3; P.append((chain([((.08 * cos(a), .08 * sin(a), 1.24), .022), ((.12 * cos(a), .12 * sin(a), 1.12 - .03 * i), .014)]), ['head']))
    r.add(P, wax, .009, .006, .05, 5)
    r.add([(ball((.108, q * .045, 1.15), .028, (.6, .8, 1.35)), ['head']) for q in (1, -1)] + [(ball((.105, 0, 1.055), .026, (.6, .8, 1.7)), ['head'])], dark, 0); r.add([(chain([((0, 0, 1.3), .014), ((.01, 0, 1.38), .008)]), ['head'])], cord, 0)
    def fly(t):
        p = t * 2 * pi; d = {'_z': .04 * sin(p), 'root': (-.08, .06 * sin(p), 0), 'head': (.05 * sin(p + 1), .08 * sin(p + 2), 0)}
        for i in range(N): d[f'd{i}'] = (.16 * sin(p + i * .9) - .15, .14 * cos(p + i * 1.7), 0)
        return d
    return r, dict(px=112, units=1.7, anims={'fly': (8, 7, fly, 8)}), {'eyes': [.12, .045, 1.15], 'flame': [0, 0, 1.42]}

def clicker():
    shell = mat('shell', (.045, .028, .018), (.27, .175, .105), 13, .8); joint = mat('joint', (.03, .02, .015), (.14, .09, .06), 24, .4); blade = mat('blade', (.2, .13, .07), (.62, .48, .3), 16, .3); soft = mat('soft', (.18, .05, .04), (.4, .16, .12), 12, .3)
    J = {'root': (None, (-.1, 0, .42), (.15, 0, .44)), 'tail': ('root', (-.2, 0, .44), (-.55, 0, .36)), 'head': ('root', (.26, 0, .46), (.46, 0, .44)), 'mand+': ('head', (.44, .05, .4), (.58, .02, .36)), 'claw+': ('root', (.24, .14, .46), (.42, .34, .72)), 'scy+': ('claw+', (.42, .34, .72), (.86, .22, .3))}
    for i, x in enumerate((.14, -.04, -.22)): s = .22 - i * .24; J[f'l{i}U+'] = ('root', (x, .15, .42), (x + s * .5, .42, .62)); J[f'l{i}L+'] = (f'l{i}U+', (x + s * .5, .42, .62), (x + s, .64, .01))
    r = Rig(sided(J))
    r.add([(ball((.28 - i * .125, 0, .5 - .01 * i * i), (.25 - .026 * abs(i - 1.6)) * (.62 if i == 3 else 1), (.52, 1.06, .56)), ['root'] if i < 4 else ['tail']) for i in range(7)] + [(chain([((.26, 0, .47), .11), ((.38, 0, .48), .1), ((.5, 0, .43), .05)]), ['head'])] + [(chain([((.26 - i * .125, q * .09, .62 - .012 * i * i), .026), ((.17 - i * .125, q * .12, .76 - .02 * i * i), .004)]), ['root'] if i < 4 else ['tail']) for i in range(6) for q in (1, -1)], shell, .011, .006, .07, 2)
    r.add([(chain([(J2[0], .038), (J2[1], .03)]), [n]) for n, J2 in ((n, (Vector(v[1]), Vector(v[2]))) for n, v in r.j.items() if n[0] == 'l' and 'U' in n)] + [(chain([(v[1], .03), (tuple((np.array(v[1]) * .4 + np.array(v[2]) * .6)), .02), (v[2], .005)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'L' in n] + [(chain([(r.j['claw' + k][1], .045), (r.j['claw' + k][2], .04)]), ['claw' + k]) for q, k in SIDES], joint, .009, .003, .03)
    r.add([(chain([((.4, q * .33, .71), .06), ((.56, q * .42, .64), (.045, .07)), ((.74, q * .38, .54), (.032, .055)), ((.88, q * .24, .45), (.02, .034)), ((.93, q * .06, .4), .005)]), ['scy' + k]) for q, k in SIDES] + [(ball((.66 + .1 * j, q * (.36 - .07 * j), .55 - .05 * j), .026, (1, 1.6, .8)), ['scy' + k]) for q, k in SIDES for j in range(2)] + [(chain([((.45, q * .05, .4), .02), ((.55, q * .06, .37), .014), ((.6, q * .015, .34), .004)]), ['mand' + k]) for q, k in SIDES], blade, .008, .002)
    r.add([(ball((.18 - i * .13, 0, .37), .12, (.7, 1.1, .4)), ['root']) for i in range(3)], soft, 0)
    def gait(d, t, k):
        for i in range(3):
            for q, s in SIDES: p = (t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi; d[f'l{i}U{s}'] = (0, q * -.22 * k * max(0, cos(p)) if 0 else q * .22 * k * max(0, cos(p)), q * .34 * k * sin(p)); d[f'l{i}L{s}'] = (0, -q * .1 * k * max(0, cos(p)), 0)
        return d
    def walk(t): p = t * 2 * pi; return gait({'root': (.03 * sin(2 * p), .03 * sin(p), .05 * sin(p)), 'tail': (.06 * sin(2 * p), 0, -.1 * sin(p)), 'head': (.05 * sin(2 * p + 1), 0, -.06 * sin(p)), 'claw+': (.08 * sin(p), 0, 0), 'claw-': (-.08 * sin(p), 0, 0), 'mand+': (0, 0, .15 * sin(2 * p)), 'mand-': (0, 0, -.15 * sin(2 * p))}, t, 1)
    def idle(t): p = t * 2 * pi; k = [0, .35, -.1, .2][round(t * 6) % 4]; return {'head': (.08 + k * .3, k, k), 'mand+': (0, 0, .5 * (round(t * 6) % 2)), 'mand-': (0, 0, -.5 * (round(t * 6) % 2)), 'claw+': (.12 + k * .2, 0, 0), 'claw-': (.12 - k * .2, 0, 0), 'tail': (-.06, 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (.38 * e, 0, 0), 'head': (-.1 * e, 0, 0), 'mand+': (0, 0, .6 * b), 'mand-': (0, 0, -.6 * b), 'claw+': (.7 * e - .9 * b * (t > .5), .1, 0), 'claw-': (.8 * e - .9 * b * (t > .5), -.1, 0), 'scy+': (.6 * e - 1.1 * b * (t > .4), 0, 0), 'scy-': (.6 * e - 1.1 * b * (t > .4), 0, 0), 'tail': (.2 * e, 0, 0)}
    return r, dict(px=160, units=2.2, anims={'freeze': (4, 6, idle, 8), 'walk': (8, 16, walk, 8, 1.5), 'lunge': (5, 14, lunge, 8)}), {'eyes': [.48, .05, .5]}

def scout():  # the listening Clicker, built like an ant: big head, long feelers, a thin waist, a heavy tail end, legs held high
    shell = mat('ashell', (.09, .02, .012), (.44, .15, .08), 12, .55, .1); joint = mat('ajoint', (.05, .015, .01), (.24, .08, .05), 22, .3); jaw = mat('ajaw', (.2, .12, .06), (.6, .42, .24), 14, .3)
    J = {'root': (None, (-.08, 0, .52), (.12, 0, .54)), 'tail': ('root', (-.16, 0, .53), (-.62, 0, .5)), 'head': ('root', (.2, 0, .58), (.52, 0, .56)), 'jaw+': ('head', (.5, .08, .5), (.74, .02, .46)), 'feel+': ('head', (.46, .07, .66), (.6, .2, .98)), 'tip+': ('feel+', (.6, .2, .98), (.98, .3, .78))}
    for i, (x, s) in enumerate(((.1, .3), (0, -.02), (-.1, -.32))): J[f'l{i}U+'] = ('root', (x, .09, .5), (x + s * .45, .3, .74)); J[f'l{i}L+'] = (f'l{i}U+', (x + s * .45, .3, .74), (x + s * 1.1, .52, .01))
    r = Rig(sided(J))
    r.add([(ball((.13, 0, .56), .13, (1.1, .85, .9)), ['root']), (ball((-.06, 0, .54), .1, (1.2, .85, .85)), ['root']), (ball((-.2, 0, .53), .045), ['tail']), (ball((.4, 0, .58), .17, (1.05, 1.02, .8)), ['head']), (ball((.47, 0, .53), .11, (1, 1.25, .7)), ['head']), (chain([((.2, 0, .57), .05), ((.3, 0, .58), .055)]), ['head', 'root'])] + [(ball((-.3 - i * .115, 0, .54 - .012 * i * i), .2 - .034 * abs(i - 1.1), (.52, 1, .92)), ['tail']) for i in range(4)] + [(chain([((-.66, 0, .47), .05), ((-.76, 0, .42), .006)]), ['tail'])], shell, .009, .004, .05, 2)
    r.add([(chain([(v[1], .034), (tuple((np.array(v[1]) + np.array(v[2])) / 2), .036), (v[2], .024)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'U' in n] + [(chain([(v[1], .024), (tuple(np.array(v[1]) * .4 + np.array(v[2]) * .6), .016), (v[2], .006)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'L' in n]
          + [(chain([((.46, q * .07, .66), .022), ((.54, q * .15, .84), .017), ((.6, q * .2, .98), .02)]), ['feel' + k]) for q, k in SIDES] + [(chain([((.6, q * .2, .98), .02), ((.8, q * .27, .93), .018), ((.98, q * .3, .78), .022)]), ['tip' + k]) for q, k in SIDES], joint, .008, .003, .03)
    r.add([(chain([((.5, q * .09, .5), .04), ((.62, q * .15, .48), (.022, .036)), ((.74, q * .11, .46), (.016, .026)), ((.78, q * .02, .45), .004)]), ['jaw' + k]) for q, k in SIDES], jaw, .007, .002)
    def legs(t, k): return {f'l{i}U{s}': (0, q * .24 * k * max(0, cos((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)), q * .36 * k * sin((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)) for i in range(3) for q, s in SIDES}
    def feel(p, k): return {'feel+': (k * sin(p), 0, k * sin(p + 1)), 'feel-': (k * sin(p + 2.2), 0, k * sin(p)), 'tip+': (k * 1.5 * sin(p * 2), 0, k * sin(p * 2 + 1)), 'tip-': (k * 1.5 * sin(p * 2 + 2), 0, k * sin(p * 2))}
    def walk(t): p = t * 2 * pi; return {**legs(t, 1), **feel(p, .16), 'root': (.02 * sin(2 * p), .02 * sin(p), .04 * sin(p)), 'tail': (.05 * sin(2 * p), 0, -.08 * sin(p)), 'head': (.05 * sin(2 * p + 1), 0, .08 * sin(p))}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {**feel(p, .3), 'head': (-.12, 0, .18 * sin(p)), 'tail': (.05 * sin(p), 0, 0), 'jaw+': (0, 0, .2 + .2 * sin(p)), 'jaw-': (0, 0, -.2 - .2 * sin(p))}
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {**feel(t * 4, .3), 'root': (.22 * e, 0, 0), 'head': (.1 * e, 0, 0), 'tail': (.3 * e, 0, 0), 'jaw+': (0, 0, .7 * b), 'jaw-': (0, 0, -.7 * b), 'feel+': (-.5 * e, 0, 0), 'feel-': (-.5 * e, 0, 0)}
    return r, dict(px=160, units=2.2, anims={'freeze': (4, 6, idle, 8), 'walk': (8, 11, walk, 8, 1.2), 'lunge': (5, 14, lunge, 8)}), {}

def gloom():
    dark = mat('dark', (.01, .008, .014), (.085, .07, .11), 8, 1.); lid = mat('lid', (.05, .025, .035), (.2, .11, .14), 14, .5); eye = mat('pale', (.42, .3, .2), (.72, .68, .56), 13, .05, .1); pupil = mat('pupil', (.003, .002, .005), (.01, .006, .015), 6, 0)
    N = 11; WALL = -.27; J = {'root': (None, (0, 0, .7), (0, 0, .95)), 'eye': ('root', (.12, 0, .86), (.3, 0, .86))}; A = []
    for i in range(N):  # the rock is behind it: nine arms lie flat against that, and only the front two come off it
        if i < 2: q = 1 - 2 * i; pts = [(.1, q * .14, .72), (.3, q * .3, .74), (.52, q * .34, .62), (.7, q * .24, .5), (.84, q * .1, .56)]
        else: a = -.62 + (i - 2) / 8 * (pi + 1.24); R = .62 + .16 * (i % 2); C, S = cos(a), sin(a); pts = [(-.04, .12 * C, .84 + .12 * S), (WALL * .7, R * .38 * C, .84 + R * .38 * S)] + [(WALL, R * f * C + .07 * sin(i * 2.1 + f * 5), max(.03, .84 + R * f * S)) for f in (.66, .9, 1.15)]
        A.append(pts); J[f'a{i}'] = ('root', pts[0], pts[2]); J[f'b{i}'] = (f'a{i}', pts[2], pts[4])
    r = Rig(J); P = [(ball((.0, 0, .84), .27, (1, 1, .95)), ['root'])] + [(ball((.17 * cos(i * 2.4), .19 * sin(i * 2.4), .84 + .17 * sin(i * 1.7)), .13 + .03 * (i % 2)), ['root']) for i in range(10) if cos(i * 2.4) < .75]
    for i in range(N):
        P.append((chain([(q, w) for q, w in zip(A[i], (.1, .072, .054, .038, .01))]), ['root', f'a{i}', f'b{i}']))
        if i > 1: P.append((ball(A[i][3], .062, (.45, 1.1, 1.1)), [f'b{i}']))  # where it holds on
    for i in range(6): a = i * 1.05; P.append((chain([((-.02, .1 * cos(a), .92 + .1 * sin(a)), .05), ((.02, .22 * cos(a), .92 + .24 * sin(a)), .026), ((.05 + .03 * (i % 2), .32 * cos(a + .2), .92 + .34 * sin(a + .2)), .004)]), ['root']))
    r.add(P, dark, .014, .022, .05, 2); r.add([(chain([((.24, .13 * cos(a), .855 + .085 * sin(a)), .042) for a in [i / 14 * 2 * pi for i in range(15)]]), ['eye']), (chain([((.2, -.12, .93), .05), ((.27, 0, .955), .05), ((.2, .12, .93), .05)]), ['eye'])], lid, .009, .008, .03)
    r.add([(ball((.205, 0, .855), .1), ['eye'])], eye, 0); r.add([(ball((.296, 0, .85), .034, (.4, .5, 1.7)), ['eye'])], pupil, 0)
    def writhe(t, k, e=0):
        p = t * 2 * pi; d = {'_z': .03 * sin(p), 'root': (0, .05 * sin(p), 0), 'eye': (.12 * sin(p + 1), 0, .22 * sin(p) * (1 - e))}
        for i in range(N):
            if i < 2: q = 1 - 2 * i; d[f'a{i}'] = (k * 1.4 * sin(p + i * 2) + .35 * e, 0, k * 1.6 * cos(p + i * 2) - q * .25 * e); d[f'b{i}'] = (k * 2.2 * sin(p + i * 2 - 1.2) + .3 * e, 0, k * 2 * cos(p + i - 1.2))
            else: d[f'a{i}'] = (0, k * .7 * sin(p + i * 2.1), 0); d[f'b{i}'] = (0, k * 1.1 * sin(p + i * 2.1 - 1), 0)  # they slide over the rock, never off it
        return d
    return r, dict(px=160, units=2.2, anims={'freeze': (6, 4, lambda t: writhe(t, .1), 8), 'walk': (8, 7, lambda t: writhe(t, .22), 8, 1.1), 'lunge': (5, 12, lambda t: writhe(t * .4, .15, ease(min(1, t * 1.5))), 8)}), {'eyes': [.32, 0, .86]}

def serpent():
    scale = mat('scale', (.025, .035, .018), (.2, .24, .125), 26, 1.); belly = mat('belly', (.35, .33, .2), (.62, .58, .4), 18, .4); gum = mat('mouth', (.2, .02, .03), (.45, .09, .1), 12, .3); fang = mat('fang', (.7, .66, .55), (.9, .87, .75), 12, .1)
    J = {'root': (None, (0, 0, .2), (.1, 0, .2)), 'head': ('root', (-.05, 0, .24), (.4, 0, .24)), 'jaw': ('head', (.0, 0, .2), (.36, 0, .13)), 'body': (None, (0, 0, 30.), (.1, 0, 30.)), 'end': (None, (0, 0, 60.), (.1, 0, 60.))}  # three pieces, two of them parked far above until it is their turn
    r = Rig(J); P = [(chain([((-.24, 0, .2), .165), ((-.08, 0, .22), .16), ((.08, 0, .26), (.13, .17)), ((.24, 0, .25), (.085, .14)), ((.38, 0, .22), (.05, .075))]), ['head']), (chain([((-.02, 0, .15), .08), ((.18, 0, .13), (.045, .1)), ((.34, 0, .13), (.03, .05))]), ['jaw'])]
    P += [(chain([((-.05 - i * .07, q * .06, .36), .03), ((-.14 - i * .07, q * (.11 + .02 * i), .46), .005)]), ['head']) for q in (1, -1) for i in range(2)]
    P += [(chain([((-.27, 0, 30.18), .15), ((0, 0, 30.2), .175), ((.27, 0, 30.18), .15)]), ['body'])] + [(chain([((.1 - i * .16, 0, 30.34), .03), ((.02 - i * .16, 0, 30.45), .004)]), ['body']) for i in range(3)]
    P += [(chain([((.25, 0, 60.15), .14), ((.0, 0, 60.13), .1), ((-.25, 0, 60.08), .055), ((-.5, 0, 60.05), .008)]), ['end'])] + [(chain([((.1 - i * .15, 0, 60.24 - .05 * i), .02), ((.02 - i * .15, 0, 60.33 - .06 * i), .003)]), ['end']) for i in range(3)]
    r.add(P, scale, .011, .007, .025, 2); r.add([(ball((.16, 0, .175), .1, (1.5, .9, .3)), ['jaw'])], gum, .009, .002); r.add([(ball((.1, q * .02, .07), .07, (2.2, 1, .4)), ['head']) for q in (1, -1)], belly, .012, .003)
    r.add([(chain([((.32, q * .045, .2), .014), ((.33, q * .045, .09), .002)]), ['head']) for q in (1, -1)] + [(chain([((.29, q * .05, .15), .01), ((.31, q * .05, .22), .002)]), ['jaw']) for q in (1, -1)], fang, 0)
    away = {'root': (0, 0, 0)}
    def piece(k):  # bring one of the three pieces to the ground, send the others out of the frame
        def fn(t): p = t * 2 * pi; return {'_piece': k, '_z': 0, 'head': (.05 * sin(p), 0, .16 * sin(p)), 'jaw': (-.12 - .1 * sin(p), 0, 0)}
        return fn
    def bite(t): e = ease(min(1, t * 1.6)); return {'_piece': 0, '_z': .08 * e, 'head': (.35 * e, 0, 0), 'jaw': (-1. * snap(t) - .1, 0, 0)}
    return r, dict(px=224, units=1.5, anims={'walk': (4, 5, piece(0), 16), 'body': (1, 1, piece(1), 16), 'end': (1, 1, piece(2), 16), 'lunge': (4, 13, bite, 16)}), {'eyes': [.2, .12, .33], 'spine': True}

def dread():
    skin = mat('dskin', (.4, .39, .42), (.74, .73, .76), 5, .25, .2); cloth = mat('cloth', (.01, .01, .012), (.075, .07, .075), 15, .8); nail = mat('nail', (.05, .04, .05), (.16, .14, .16), 20, .2)
    r = Rig(sided({'root': (None, (0, 0, 1.18), (0, 0, 1.25)), 'spine': ('root', (0, 0, 1.25), (0, 0, 1.5)), 'chest': ('spine', (0, 0, 1.5), (.03, 0, 1.8)), 'neck': ('chest', (.04, 0, 1.86), (.08, 0, 2.02)), 'head': ('neck', (.08, 0, 2.03), (.12, 0, 2.3)), 'armU+': ('chest', (.02, .2, 1.8), (-.02, .29, 1.35)), 'armL+': ('armU+', (-.02, .29, 1.35), (.08, .28, .86)), 'hand+': ('armL+', (.08, .28, .86), (.14, .27, .5)),
        'legU+': ('root', (0, .09, 1.16), (.04, .11, .62)), 'legL+': ('legU+', (.04, .11, .62), (-.02, .11, .08)), 'foot+': ('legL+', (-.02, .11, .07), (.16, .12, .02)), 'tail+': ('root', (-.08, .1, 1.1), (-.2, .13, .45))}))
    C = [(chain([((0, 0, 1.12), (.11, .14)), ((0, 0, 1.35), (.09, .115)), ((.01, 0, 1.62), (.12, .17)), ((.02, 0, 1.8), (.1, .19)), ((.04, 0, 1.9), .06)]), ['root', 'spine', 'chest'])]
    for q, k in SIDES:
        C += [(chain([((0, q * .08, 1.16), .085), ((.03, q * .1, .85), .055), ((.04, q * .11, .62), .046), ((.0, q * .11, .3), .036), ((-.02, q * .11, .1), .036)]), ['legU' + k, 'legL' + k]), (chain([((.0, q * .16, 1.81), .07), ((.0, q * .23, 1.72), .058), ((-.02, q * .29, 1.35), .042), ((.05, q * .285, 1.05), .04), ((.07, q * .28, .92), .05)]), ['armU' + k, 'armL' + k])]
        for i in range(4): C.append((chain([((-.07 + .03 * i, q * (.06 + .035 * i), 1.18), .05), ((-.12 + .03 * i, q * (.08 + .04 * i), .8), .04), ((-.2 + .04 * i, q * (.08 + .05 * i), .5 - .05 * sin(i * 3)), .008)]), ['tail' + k]))
    r.add(C, cloth, .014, .01, .05, 3)
    S = [(ball((.1, 0, 2.17), .115, (1.02, .84, 1.5)), ['head']), (chain([((.04, 0, 1.86), .05), ((.08, 0, 2.04), .048)]), ['neck'])]
    for q, k in SIDES:
        S += [(chain([((.07, q * .28, .92), .028), ((.1, q * .28, .84), .034), ((.11, q * .28, .78), .03)]), ['armL' + k, 'hand' + k]), (chain([((-.05, q * .11, .05), .036), ((.06, q * .115, .04), .034), ((.17, q * .12, .02), .016)]), ['foot' + k])]
        S += [(chain([((.09 + f * .014, q * (.24 + f * .026), .78), .013), ((.12 + f * .03, q * (.205 + f * .05), .62), .01), ((.1 + f * .03, q * (.21 + f * .048), .42), .004)]), ['hand' + k]) for f in range(4)]
    r.add(S, skin, .011, .003, .08, 6); r.add([(ball((.205, 0, 2.08), .012, (.5, 2.4, .35)), ['head'])], nail, 0)
    def walk(t):  # stilt steps, head always level
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (-.06, .05 * g, .1 * g), 'spine': (-.08, 0, -.12 * g), 'chest': (-.1, -.05 * g, -.08 * g), 'neck': (-.1, 0, 0), 'head': (.26, 0, .1 * g), 'legU+': (.55 * g + .06, 0, 0), 'legL+': (-.8 * max(0, c) - .06, 0, 0), 'legU-': (-.55 * g + .06, 0, 0), 'legL-': (-.8 * max(0, -c) - .06, 0, 0),
            'armU+': (-.22 * g - .05, 0, 0), 'armU-': (.22 * g - .05, 0, 0), 'armL+': (.2 + .1 * c, 0, 0), 'armL-': (.2 - .1 * c, 0, 0), 'hand+': (.15 * c, 0, 0), 'hand-': (-.15 * c, 0, 0), 'tail+': (-.2 - .1 * c, 0, 0), 'tail-': (-.2 + .1 * c, 0, 0)}
    def idle(t): p = t * 2 * pi; return {'chest': (.02 * sin(p), 0, 0), 'neck': (0, .12 * sin(p), 0), 'head': (-.05, .38 * sin(p), .1 * sin(p)), 'armU+': (.02 * sin(p), .03, 0), 'armU-': (-.02 * sin(p), -.03, 0), 'hand+': (.12 * sin(p + 1), 0, 0), 'hand-': (.12 * sin(p + 2), 0, 0), 'tail+': (-.05, 0, 0), 'tail-': (-.05, 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.5)); b = snap(t); return {'root': (-.25 * e, 0, 0), 'spine': (-.3 * e, 0, 0), 'chest': (-.3 * e, 0, 0), 'neck': (.35 * e, 0, 0), 'head': (.35 * e, .3 * b, 0), 'legU+': (.7 * e, 0, 0), 'legL+': (-.4 * e, 0, 0), 'legU-': (-.3 * e, 0, 0), 'armU+': (2. * e, .6 * (1 - e) + .15, 0), 'armU-': (1.85 * e, -.6 * (1 - e) - .15, 0), 'armL+': (.5 * b, 0, 0), 'armL-': (.6 * b, 0, 0), 'hand+': (-.6 * b, 0, 0), 'hand-': (-.6 * b, 0, 0), 'tail+': (-.4 * e, 0, 0), 'tail-': (-.4 * e, 0, 0)}
    return r, dict(px=208, units=3., anims={'freeze': (4, 2, idle, 8), 'walk': (8, 11, walk, 8, 2.6), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.2, .05, 2.2]}

def patience():
    shroud = mat('shroud', (.16, .13, .09), (.56, .49, .36), 17, 1.); bone = mat('rib', (.38, .32, .22), (.7, .62, .46), 14, .4); dark = mat('inside', (.006, .005, .004), (.03, .02, .015), 9, .2); brass = mat('brass', (.32, .18, .04), (.72, .48, .15), 12, .2)
    r = Rig(sided({'root': (None, (0, 0, .9), (0, 0, .96)), 'spine': ('root', (0, 0, .96), (.0, 0, 1.2)), 'chest': ('spine', (0, 0, 1.2), (.06, 0, 1.5)), 'head': ('chest', (.12, 0, 1.56), (.24, 0, 1.68)), 'pend': ('chest', (.14, 0, 1.38), (.14, 0, 1.06)), 'armU+': ('chest', (.04, .2, 1.48), (.36, .26, 1.4)), 'armL+': ('armU+', (.36, .26, 1.4), (.7, .2, 1.42)), 'legU+': ('root', (0, .09, .88), (.02, .1, .48)), 'legL+': ('legU+', (.02, .1, .48), (-.03, .1, .06)), 'foot+': ('legL+', (-.03, .1, .06), (.12, .1, .02)), 'hem+': ('root', (-.02, .12, .85), (-.05, .16, .2))}))
    S = [(chain([((0, 0, .86), (.13, .16)), ((-.03, 0, 1.02), (.09, .12)), ((-.06, 0, 1.25), (.07, .15)), ((-.02, 0, 1.46), (.12, .2)), ((.08, 0, 1.55), .08)]), ['root', 'spine', 'chest']), (chain([((.1 + .085 * cos(a), .1 * sin(a), 1.57 + .025 * sin(a * 3)), .032) for a in [i / 12 * 2 * pi for i in range(13)]]), ['chest'])]  # a collar, and nothing in it
    for q, k in SIDES:
        S += [(chain([((0, q * .08, .88), .085), ((.02, q * .1, .5), .06), ((-.03, q * .1, .1), .05), ((.1, q * .1, .03), .032)]), ['legU' + k, 'legL' + k, 'foot' + k]), (chain([((.02, q * .17, 1.49), .07), ((.2, q * .245, 1.43), .055), ((.36, q * .26, 1.4), .048), ((.55, q * .235, 1.41), .042), ((.7, q * .2, 1.42), .034)]), ['armU' + k, 'armL' + k])]
        for i in range(6): b = q * (.3 + i * .5); S.append((chain([((.13 * cos(b), .16 * sin(b), .9), .045), ((.17 * cos(b), .2 * sin(b), .55), .036), ((.2 * cos(b), .22 * sin(b), .22 + .12 * abs(sin(i * 2.1))), .006)]), ['hem' + k]))
        for i in range(5): S.append((chain([((.2 + .1 * i, q * .25, 1.39), .026), ((.2 + .1 * i, q * .25, 1.24 - .05 * (i % 3)), .005)]), ['armU' + k if i < 2 else 'armL' + k]))
    r.add(S, shroud, .013, .012, .035, 2)
    r.add([(chain([((-.04, q * .06, 1.44 - i * .075), .016), ((.1, q * (.17 - .012 * i), 1.42 - i * .075), .016), ((.2 - .008 * i, q * .05, 1.38 - i * .078), .012)]), ['chest']) for q in (1, -1) for i in range(5)] + [(chain([((.69, q * (.18 + f * .02), 1.42), .015), ((.8, q * (.16 + f * .04), 1.43), .011), ((.88, q * (.15 + f * .045), 1.37), .004)]), ['armL' + k]) for q, k in SIDES for f in range(3)], bone, .008, .002, .03)
    r.add([(ball((.02, 0, 1.24), .115, (.6, 1.1, 1.5)), ['chest']), (ball((.1, 0, 1.585), .085, (1, 1.1, .45)), ['chest'])], dark, 0)
    r.add([(tube((.14, 0, 1.4), (.14, 0, 1.12), .008), ['pend']), (ball((.14, 0, 1.09), .05, (.45, 1, 1)), ['pend']), (tube((.14, -.1, 1.4), (.14, .1, 1.4), .01), ['chest'])], brass, 0)
    def walk(t):  # slow, even, a step for each swing of the pendulum
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (-.05, .07 * g, 0), 'spine': (-.05, -.04 * g, 0), 'head': (-.05, .1 * g, 0), 'pend': (0, .62 * c, 0), 'legU+': (.32 * g, 0, 0), 'legL+': (-.4 * max(0, c), 0, 0), 'legU-': (-.32 * g, 0, 0), 'legL-': (-.4 * max(0, -c), 0, 0), 'armU+': (-.05 * g, .03 * c, 0), 'armU-': (.05 * g, .03 * c, 0), 'armL+': (.05 * c, 0, 0), 'armL-': (-.05 * c, 0, 0), 'hem+': (.18 * g - .05, 0, 0), 'hem-': (-.18 * g - .05, 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'head': (-.1, .05 * sin(p), 0), 'pend': (0, .62 * cos(p), 0), 'armU+': (.03 * sin(p), 0, 0), 'armU-': (-.03 * sin(p), 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.4)); return {'spine': (-.2 * e, 0, 0), 'head': (.3 * e, 0, 0), 'pend': (.9 * e, 0, 0), 'armU+': (.12 * e, 0, -.25 * e), 'armU-': (.12 * e, 0, .25 * e), 'armL+': (.15 * e, 0, 0), 'armL-': (.15 * e, 0, 0), 'legU+': (.4 * e, 0, 0), 'legU-': (-.3 * e, 0, 0)}
    def fold(t): b = .03 * sin(t * pi); return {'spine': (.04 + b, 0, 0), 'pend': (0, 0, 0), 'armU+': (-.75, .0, -.15), 'armU-': (-.75, 0, .15), 'armL+': (.95 + b, 0, -1.45), 'armL-': (.7 + b, 0, 1.45)}  # it waits with its arms crossed, and its clock stands still
    return r, dict(px=176, units=2.4, anims={'freeze': (4, 4, idle, 8), 'walk': (8, 7, walk, 8, 1.2), 'lunge': (5, 10, lunge, 8), 'fold': (2, 1, fold, 8)}), {}

def bloodgill():
    skin = mat('gskin', (.02, .045, .045), (.17, .27, .255), 10, .5, .1); belly = mat('gbelly', (.35, .4, .36), (.62, .66, .58), 12, .3); fin = mat('fin', (.06, .02, .02), (.24, .1, .095), 14, .5); tooth = mat('tooth', (.6, .58, .48), (.85, .83, .7), 12, .1); gill = mat('gill', (.25, .01, .02), (.6, .06, .07), 20, .4)
    T = [(-.12, .3), (-.38, .24), (-.62, .18), (-.86, .14), (-1.08, .12)]; J = {'root': (None, (-.05, 0, .36), (.15, 0, .42)), 'chest': ('root', (.08, 0, .38), (.34, 0, .5)), 'head': ('chest', (.36, 0, .52), (.66, 0, .5)), 'jaw': ('head', (.4, 0, .44), (.64, 0, .36)), 'armU+': ('chest', (.24, .16, .45), (.34, .4, .34)), 'armL+': ('armU+', (.34, .4, .34), (.56, .36, .04)), 'pel+': ('root', (-.1, .1, .26), (-.16, .34, .06))}
    for i in range(4): J[f't{i}'] = ('root' if i == 0 else f't{i-1}', (T[i][0], 0, T[i][1]), (T[i + 1][0], 0, T[i + 1][1]))
    r = Rig(sided(J)); P = [(chain([((.5, 0, .53), .12), ((.36, 0, .51), .14), ((.2, 0, .45), .165), ((.02, 0, .36), .15), ((-.15, 0, .28), .13), ((-.38, 0, .23), .1), ((-.62, 0, .18), .07), ((-.86, 0, .14), .045), ((-1.08, 0, .12), .02)]), ['head', 'chest', 'root', 't0', 't1', 't2', 't3']), (chain([((.5, 0, .56), .1), ((.62, 0, .53), (.075, .1)), ((.7, 0, .49), (.04, .06))]), ['head']), (chain([((.42, 0, .42), .07), ((.56, 0, .39), (.045, .09)), ((.68, 0, .4), (.026, .05))]), ['jaw'])]
    for q, k in SIDES: P += [(chain([((.22, q * .13, .46), .075), ((.29, q * .28, .42), .05), ((.34, q * .4, .34), .042), ((.45, q * .39, .17), .034), ((.55, q * .36, .04), .03)]), ['armU' + k, 'armL' + k])] + [(chain([((.54, q * .36, .04), .02), ((.66, q * (.29 + f * .05), .025), .012), ((.74, q * (.27 + f * .065), .01), .003)]), ['armL' + k]) for f in range(4)]
    r.add(P, skin, .012, .006, .05); r.add([(ball((.14 - i * .15, 0, .33 - i * .04), .12 - .012 * i, (1, .8, .6)), ['chest', 'root'] if i < 2 else ['t0']) for i in range(4)], belly, 0)
    spine_ = [((.4 - i * .1), .66 - abs(i - 2) * .012 - max(0, i - 2) * .052) for i in range(14)]
    r.add([(film([(x + .05, 0, z - .1), (x - .01, 0, z + .07 + .05 * sin(i * .9) ** 2), (x - .07, 0, z + .02), (x - .08, 0, z - .14)]), ['head' if i < 1 else 'chest' if i < 3 else 'root' if i < 6 else f't{min(3, (i - 6) // 2)}']) for i, (x, z) in enumerate(spine_)] + [(film([(-.9, 0, .15), (-1.1, 0, .34), (-1.24, 0, .3), (-1.14, 0, .14), (-1.24, 0, .03), (-1.02, 0, .06)]), ['t3'])] + [(film([(-.08, q * .1, .26), (-.1, q * .38, .1), (-.22, q * .36, .06), (-.24, q * .12, .2)]), ['pel' + k]) for q, k in SIDES], fin, 0)
    r.add([(chain([((.5 + .045 * i, q * (.085 - .012 * i), .475), .012), ((.51 + .045 * i, q * (.085 - .012 * i), .4), .002)]), ['head']) for i in range(5) for q in (1, -1)] + [(chain([((.52 + .045 * i, q * (.075 - .012 * i), .42), .01), ((.53 + .045 * i, q * (.075 - .012 * i), .48), .002)]), ['jaw']) for i in range(4) for q in (1, -1)], tooth, 0)
    r.add([(chain([((.3 - i * .05, q * .135, .58), .012), ((.27 - i * .05, q * .165, .5), .014), ((.29 - i * .05, q * .15, .42), .01)]), ['chest']) for i in range(4) for q in (1, -1)], gill, .008, .002)
    def walk(t):
        p = t * 2 * pi; g = sin(p); d = {'root': (.04 * sin(2 * p), .06 * g, .14 * g), 'chest': (.05, 0, -.18 * g), 'head': (.02, 0, .16 * g), 'jaw': (-.18 - .1 * sin(p), 0, 0), 'armU+': (.0, .25 * max(0, cos(p)), .5 * g), 'armU-': (.0, -.25 * max(0, -cos(p)), .5 * g), 'armL+': (.25 * g, 0, 0), 'armL-': (-.25 * g, 0, 0), 'pel+': (0, .2 * g, 0), 'pel-': (0, .2 * g, 0)}
        for i in range(4): d[f't{i}'] = (0, 0, .34 * sin(p - 1 - i * .9))
        return d
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'chest': (.03 * sin(p), 0, 0), 'head': (.06 * sin(p), .1 * sin(p), .12 * sin(p)), 'jaw': (-.14 - .12 * sin(p), 0, 0), **{f't{i}': (0, 0, .16 * sin(p - i * .8)) for i in range(4)}}
    def lunge(t): e = ease(min(1, t * 1.5)); return {'root': (.22 * e, 0, 0), 'chest': (.28 * e, 0, 0), 'head': (-.1 * e, .3 * snap(t), 0), 'jaw': (-1. * snap(t) - .1, 0, 0), 'armU+': (0, .5 * e, .7 * e), 'armU-': (0, -.5 * e, -.7 * e), 't0': (-.15 * e, 0, .2 * e), 't1': (-.05, 0, -.3 * e), 't2': (0, 0, .4 * e)}
    return r, dict(px=176, units=2.5, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 10, walk, 8, 1.5), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.58, .1, .62]}

def siltclaw():  # blind, flat and wide: a cave crab with one great claw, and bristles where eyes should be
    shell = mat('cshell', (.10, .085, .07), (.46, .40, .33), 11, .9); limb = mat('climb', (.12, .08, .06), (.50, .36, .27), 18, .5); claw = mat('cclaw', (.22, .09, .06), (.66, .37, .25), 12, .5); tip = mat('ctip', (.03, .02, .02), (.12, .08, .07), 20, .2); hairs = mat('chair', (.3, .26, .2), (.7, .64, .52), 20, .2)
    J = {'root': (None, (-.1, 0, .3), (.12, 0, .3)), 'armU+': ('root', (.2, .24, .3), (.42, .46, .32)), 'claw+': ('armU+', (.42, .46, .32), (.78, .3, .3)), 'jaw+': ('claw+', (.56, .34, .33), (.84, .22, .34)), 'feel+': ('root', (.3, .07, .36), (.7, .16, .5))}
    for i, (x, s) in enumerate(((.12, .16), (-.04, -.02), (-.2, -.24))): J[f'l{i}U+'] = ('root', (x, .3, .28), (x + s * .5, .56, .46)); J[f'l{i}L+'] = (f'l{i}U+', (x + s * .5, .56, .46), (x + s, .8, .01))
    r = Rig(sided(J))
    r.add([(ball((-.02, 0, .33), .34, (.86, 1.18, .46)), ['root']), (ball((.16, 0, .31), .22, (.8, 1.2, .5)), ['root'])] + [(ball((-.2 + .11 * i, .3 * sin(i * 2.3 + j), .46 - .02 * abs(i - 1)), .045), ['root']) for i in range(4) for j in range(3)] + [(chain([((.16 - i * .13, q * (.33 + .03 * sin(i * 1.6)), .33), .035), ((.14 - i * .14, q * .45, .36), .005)]), ['root']) for i in range(4) for q in (1, -1)], shell, .011, .009, .06, 2)
    r.add([(chain([(v[1], .045), (tuple((np.array(v[1]) + np.array(v[2])) / 2), .05), (v[2], .034)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'U' in n] + [(chain([(v[1], .034), (tuple(np.array(v[1]) * .4 + np.array(v[2]) * .6), .024), (v[2], .006)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'L' in n] + [(chain([((.2, q * .24, .3), .06), ((.32, q * .37, .33), .065), ((.42, q * .46, .32), .06)]), ['armU' + k]) for q, k in SIDES], limb, .009, .004, .03)
    big = {'+': 1.5, '-': .95}
    r.add([(chain([((.42, q * .46, .32), .06 * big[k]), ((.54, q * .42, .32), (.075 * big[k], .1 * big[k])), ((.66, q * .35, .29), (.05 * big[k], .06 * big[k]))]), ['claw' + k]) for q, k in SIDES], claw, .01, .006, .04)
    r.add([(chain([((.64, q * .36, .27), .05 * big[k]), ((.78, q * .3, .24), .034 * big[k]), ((.9, q * .2, .27), .006)]), ['claw' + k]) for q, k in SIDES] + [(chain([((.58, q * .36, .36), .045 * big[k]), ((.74, q * .28, .41), .032 * big[k]), ((.87, q * .19, .31), .006)]), ['jaw' + k]) for q, k in SIDES], tip, .008, .002)
    r.add([(chain([((.3, q * .07, .36), .012), ((.5, q * .13, .5), .008), ((.78, q * .2, .44), .002)]), ['feel' + k]) for q, k in SIDES] + [(chain([((.3, y * .05, .33), .01), ((.38, y * .06, .3 - .02 * abs(y)), .002)]), ['root']) for y in range(-3, 4)], hairs, 0)
    def legs(t, k): return {f'l{i}{b}{s}': ((0, q * .3 * k * max(0, cos((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)), q * .34 * k * sin((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)) if b == 'U' else (0, 0, 0)) for i in range(3) for b in 'UL' for q, s in SIDES}
    def walk(t): p = t * 2 * pi; return {**legs(t, 1), 'root': (.03 * sin(2 * p), .04 * sin(p), .05 * sin(p)), 'armU+': (.1 * sin(p), 0, .08), 'armU-': (-.1 * sin(p), 0, -.08), 'jaw+': (-.25, 0, 0), 'jaw-': (-.2, 0, 0), 'feel+': (.2 * sin(p), 0, .2 * sin(p + 1)), 'feel-': (.2 * sin(p + 2), 0, .2 * sin(p))}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'feel+': (.12 * sin(p), 0, .35 * sin(p)), 'feel-': (.12 * sin(p + 2), 0, .35 * sin(p + 2)), 'jaw+': (-.1 - .1 * sin(p), 0, 0), 'root': (.015 * sin(p), 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (.2 * e, 0, 0), 'armU+': (.5 * e, 0, -.35 * e), 'armU-': (.4 * e, 0, .35 * e), 'jaw+': (-.9 * b, 0, 0), 'jaw-': (-.8 * b, 0, 0), 'feel+': (.5 * e, 0, 0), 'feel-': (.5 * e, 0, 0)}
    return r, dict(px=224, units=2.3, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 15, walk, 8, 1.3), 'lunge': (5, 14, lunge, 8)}), {}

def spider():  # as wide as a tunnel, low and hairy, blind: the eyes are there but clouded over
    hide = mat('sphide', (.035, .026, .022), (.21, .15, .12), 15, .9); belly = mat('spbelly', (.045, .03, .028), (.30, .20, .155), 8, .8); hair = mat('sphair', (.05, .04, .032), (.26, .19, .145), 22, .4); fang = mat('spfang', (.02, .012, .01), (.13, .05, .035), 18, .2); dead = mat('spdead', (.34, .35, .36), (.62, .63, .62), 12, .1)
    J = {'root': (None, (-.05, 0, .52), (.3, 0, .5)), 'abdomen': ('root', (-.16, 0, .56), (-.85, 0, .72)), 'palp+': ('root', (.3, .1, .46), (.6, .15, .22)), 'fang+': ('root', (.36, .055, .42), (.46, .05, .2))}
    LEG = ((.24, .95, .72), (.1, .3, 1.02), (-.04, -.35, 1.02), (-.16, -.95, .8))  # hip x, foot x, foot y
    for i, (h, fx, fy) in enumerate(LEG): J[f'l{i}U+'] = ('root', (h, .17, .5), (h + (fx - h) * .45, fy * .62, 1.0)); J[f'l{i}L+'] = (f'l{i}U+', (h + (fx - h) * .45, fy * .62, 1.0), (fx, fy, .01))
    r = Rig(sided(J)); rs = np.random.RandomState(4)
    def bristles(c, rad, s, joint, n, l=.09):
        out = []
        for _ in range(n):
            d = rs.normal(size=3); d /= np.linalg.norm(d); p = np.array(c) + d * rad * np.array(s); out.append((chain([(tuple(p), .009), (tuple(p + d * l * .7 + np.array([-.045, 0, .012])), .002)]), [joint]))
        return out
    r.add([(ball((.1, 0, .52), .24, (1.12, .92, .66)), ['root']), (ball((.28, 0, .5), .15, (.9, 1.05, .8)), ['root'])] + [(chain([(v[1], .062), (tuple(np.array(v[1]) * .5 + np.array(v[2]) * .5), .066), (v[2], .05)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'U' in n] + [(chain([(v[1], .05), (tuple(np.array(v[1]) * .55 + np.array(v[2]) * .45 + np.array([0, 0, .06])), .036), (v[2], .01)]), [n]) for n, v in r.j.items() if n[0] == 'l' and 'L' in n] + [(chain([((.3, q * .1, .46), .045), ((.47, q * .17, .43), .04), ((.6, q * .15, .22), .018)]), ['palp' + k]) for q, k in SIDES], hide, .012, .007, .04, 3)
    r.add([(ball((-.52, 0, .68), .4, (1.12, .95, .88)), ['abdomen']), (ball((-.17, 0, .56), .1, (1.2, .8, .8)), ['abdomen', 'root']), (chain([((-.88, 0, .6), .08), ((-1.02, 0, .5), .03)]), ['abdomen'])], belly, .014, .012, .09, 3)
    r.add(bristles((-.52, 0, .68), .4, (1.12, .95, .88), 'abdomen', 150, .13) + bristles((.1, 0, .52), .24, (1.12, .92, .66), 'root', 40) + [(chain([(tuple(p), .007), (tuple(p + np.array([rs.uniform(-.05, .05), rs.uniform(-.05, .05), rs.uniform(.03, .08)])), .002)]), [n]) for n, v in r.j.items() if n[0] == 'l' for t in np.linspace(.12, .85, 7) for p in [np.array(v[1]) * (1 - t) + np.array(v[2]) * t + np.array([0, 0, .045])]], hair, 0)
    r.add([(chain([((.37, q * .06, .47), .06), ((.44, q * .062, .36), .045), ((.42, q * .045, .2), .006)]), ['fang' + k]) for q, k in SIDES], fang, .008, .003)
    r.add([(ball((x, q * y, z), s), ['root']) for q in (1, -1) for x, y, z, s in ((.405, .04, .565, .026), (.385, .095, .56, .02), (.36, .055, .605, .018), (.33, .12, .59, .016))], dead, .007, 0)
    def legs(t, k):
        out = {}
        for i in range(4):
            for q, s in SIDES: p = (t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi; out[f'l{i}U{s}'] = (0, q * .24 * k * max(0, cos(p)), -q * .27 * k * sin(p)); out[f'l{i}L{s}'] = (0, -q * .12 * k * max(0, cos(p)), 0)
        return out
    def walk(t): p = t * 2 * pi; return {**legs(t, 1), 'root': (.025 * sin(2 * p), .03 * sin(p), .03 * sin(p)), 'abdomen': (.04 * sin(2 * p + 1), 0, -.07 * sin(p)), 'palp+': (.25 * sin(p), 0, 0), 'palp-': (-.25 * sin(p), 0, 0)}
    def still(t): p = t / (4 / 6) * 2 * pi; return {'abdomen': (.03 * sin(p), 0, 0), 'palp+': (.18 * sin(p), 0, 0), 'palp-': (.18 * sin(p + 2), 0, 0), 'l0U+': (0, .1 * max(0, sin(p)), 0), 'l0U-': (0, -.1 * max(0, -sin(p)), 0)}
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (.32 * e, 0, 0), 'abdomen': (-.35 * e, 0, 0), 'l0U+': (.3 * e, .75 * e, -.35 * e), 'l0U-': (.3 * e, -.75 * e, .35 * e), 'l0L+': (0, .5 * b, 0), 'l0L-': (0, -.5 * b, 0), 'l1U+': (.1 * e, .3 * e, 0), 'l1U-': (.1 * e, -.3 * e, 0), 'fang+': (.7 * b, .2 * b, 0), 'fang-': (.7 * b, -.2 * b, 0), 'palp+': (.6 * e, 0, 0), 'palp-': (.6 * e, 0, 0)}
    return r, dict(px=276, units=3.2, anims={'freeze': (4, 3, still, 8), 'walk': (8, 14, walk, 8, 1.7), 'lunge': (5, 13, lunge, 8)}), {}

def beetle():  # stands in for the spider when Arachnophobia is on: a round, shiny dome on six short legs, with a glue spout and clubbed feelers. Keep it nothing like a spider
    shell = mat('btshell', (.03, .10, .085), (.12, .36, .27), 4, .25); rim = mat('btrim', (.16, .09, .03), (.46, .30, .11), 9, .4); limb = mat('btlimb', (.05, .035, .025), (.2, .135, .085), 16, .4); glue = mat('btglue', (.62, .38, .08), (.95, .72, .28), 5, .1, .2)
    J = {'root': (None, (-.4, 0, .4), (.3, 0, .4)), 'head': ('root', (.48, 0, .36), (.82, 0, .36)), 'wing+': ('root', (.3, .02, .75), (-.7, .25, .6)), 'feel+': ('head', (.7, .13, .44), (1.02, .34, .72))}
    for i, (x, s) in enumerate(((.36, .16), (-.02, 0), (-.4, -.16))): J[f'l{i}+'] = ('root', (x, .42, .24), (x + s, .72, .01))
    r = Rig(sided(J))
    r.add([(ball((-.16, q * .035, .36), .56, (1.18, .92, .92)), ['wing' + k]) for q, k in SIDES], shell, .014, .004, .1, 2)
    r.add([(ball((-.12, 0, .27), .6, (1.18, 1.0, .3)), ['root']), (ball((.46, 0, .38), .33, (.62, 1.12, .82)), ['root']), (ball((.72, 0, .34), .17, (1, 1.15, .85)), ['head'])] + [(chain([((.3 - i * .13, 0, .885 - .012 * i * i), .022), ((.17 - i * .13, 0, .885 - .012 * (i + 1) ** 2), .022)]), ['root']) for i in range(6)], rim, .013, .005, .06, 3)
    r.add([(chain([(v[1], .08), (tuple((np.array(v[1]) + np.array(v[2])) / 2 + np.array([0, 0, .05])), .066), (v[2], .045)]), [n]) for n, v in r.j.items() if n[0] == 'l'] + [(chain([((.76, q * .1, .42), .022), ((.9, q * .25, .62), .017), ((1.02, q * .34, .7), .017)]), ['feel' + k]) for q, k in SIDES] + [(ball((1.04, q * .35, .72), .055), ['feel' + k]) for q, k in SIDES], limb, .01, .003)
    r.add([(chain([((.84, 0, .33), .075), ((.97, 0, .32), .055), ((1.03, 0, .315), .07)]), ['head']), (ball((1.06, 0, .29), .05, (1, 1, 1.3)), ['head'])], glue, .01, .002)
    def legs(t, k): return {f'l{i}{s}': (0, q * .28 * k * max(0, cos((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)), -q * .38 * k * sin((t + (.5 if (i + (q < 0)) % 2 else 0)) * 2 * pi)) for i in range(3) for q, s in SIDES}
    def walk(t): p = t * 2 * pi; return {**legs(t, 1), 'root': (.02 * sin(2 * p), .045 * sin(p), .03 * sin(p)), 'feel+': (.2 * sin(p), 0, .15 * sin(p)), 'feel-': (-.2 * sin(p), 0, .15 * sin(p))}
    def still(t): p = t / (4 / 6) * 2 * pi; return {'feel+': (.2 * sin(p), 0, .2 * sin(p)), 'feel-': (.2 * sin(p + 2), 0, .2 * sin(p + 2)), 'head': (.05 * sin(p), 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (.14 * e, 0, 0), 'head': (.35 * b, 0, 0), 'feel+': (.5 * e, 0, 0), 'feel-': (.5 * e, 0, 0)}
    return r, dict(px=276, units=3.2, anims={'freeze': (4, 3, still, 8), 'walk': (8, 12, walk, 8, 1.3), 'lunge': (5, 13, lunge, 8)}), {}


def warden():  # a grave ape: all shoulder and forearm, plated in the bones of what it has killed, under a horned skull
    hide = mat('whide', (.03, .026, .026), (.16, .13, .115), 11, .8); bone = mat('wbone', (.34, .29, .2), (.74, .67, .52), 13, .6); dark = mat('wdark', (.004, .003, .003), (.02, .012, .01), 9, .1); gore = mat('wgore', (.08, .006, .006), (.26, .03, .025), 14, .5)
    r = Rig(sided({'root': (None, (-.42, 0, .72), (-.2, 0, .86)), 'spine': ('root', (-.2, 0, .88), (.12, 0, 1.18)), 'chest': ('spine', (.12, 0, 1.18), (.42, 0, 1.34)), 'neck': ('chest', (.46, 0, 1.3), (.66, 0, 1.22)), 'head': ('neck', (.68, 0, 1.22), (1.02, 0, 1.02)), 'jaw': ('head', (.72, 0, 1.08), (1., 0, .92)),
        'armU+': ('chest', (.36, .36, 1.28), (.42, .56, .8)), 'armL+': ('armU+', (.42, .56, .8), (.62, .52, .24)), 'hand+': ('armL+', (.62, .52, .22), (.8, .5, .04)),
        'legU+': ('root', (-.44, .2, .7), (-.26, .28, .4)), 'legL+': ('legU+', (-.26, .28, .4), (-.48, .28, .08)), 'foot+': ('legL+', (-.48, .28, .07), (-.24, .29, .02))}))
    P = [(chain([((-.5, 0, .72), .2), ((-.28, 0, .88), .22), ((-.02, 0, 1.06), (.27, .3)), ((.22, 0, 1.24), (.3, .38)), ((.42, 0, 1.3), (.24, .3)), ((.62, 0, 1.24), .15)]), ['root', 'spine', 'chest', 'neck']), (ball((.76, 0, 1.2), .15, (1.1, .9, .95)), ['head'])]
    for q, k in SIDES:
        P += [(chain([((.3, q * .3, 1.32), .22), ((.38, q * .48, 1.12), .17), ((.42, q * .56, .82), .13), ((.5, q * .56, .56), .15), ((.6, q * .53, .28), .12)]), ['armU' + k, 'armL' + k]), (chain([((-.42, q * .16, .72), .19), ((-.28, q * .27, .46), .13), ((-.44, q * .28, .18), .085), ((-.46, q * .28, .06), .08), ((-.28, q * .29, .04), .06)]), ['legU' + k, 'legL' + k, 'foot' + k])]
        P.append((ball((.64, q * .52, .17), .13, (1.1, 1.15, .85)), ['hand' + k, 'armL' + k]))
        for f in range(4): P.append((chain([((.62, q * (.44 + f * .055), .2), .055), ((.76, q * (.42 + f * .065), .14), .045), ((.78, q * (.42 + f * .065), .04), .035)]), ['hand' + k]))
    r.add(P, hide, .017, .016, .05, 3)
    B = [(chain([((.7, 0, 1.33), (.1, .13)), ((.84, 0, 1.27), (.09, .11)), ((1.0, 0, 1.12), (.05, .06)), ((1.08, 0, 1.03), (.03, .045))]), ['head']), (chain([((.74, 0, 1.07), .06), ((.9, 0, .98), (.03, .06)), ((1.02, 0, .95), (.02, .04))]), ['jaw'])]
    for q, k in SIDES:
        B += [(chain([((.76, q * .04, 1.27), .07), ((.7, q * .16, 1.36), .055), ((.64, q * .32, 1.45), .045), ((.7, q * .46, 1.56), .032), ((.88, q * .5, 1.66), .006)]), ['head']), (ball((.3, q * .44, 1.36), .16, (1.05, .8, .75)), ['armU' + k]), (ball((.42, q * .6, .98), .1, (.8, .6, 1.4)), ['armU' + k])]
        B += [(chain([((.5, q * .66, .74 - i * .13), .035), ((.42, q * .75, .8 - i * .13), .004)]), ['armL' + k]) for i in range(3)] + [(chain([((.88 + .05 * i, q * (.075 - .012 * i), 1.1 - .03 * i), .016), ((.89 + .05 * i, q * (.075 - .012 * i), 1.0 - .03 * i), .003)]), ['head']) for i in range(4)]
        B += [(chain([((.02 - i * .13, q * .08, 1.36 - i * .1), .03), ((.0 - i * .13, q * .3, 1.24 - i * .1), .034), ((.08 - i * .13, q * .36, 1.0 - i * .06), .018)]), ['spine', 'root'] if i else ['chest', 'spine']) for i in range(4)]
    B += [(chain([((.3 - i * .13, 0, 1.52 - i * .085 - .012 * i * i), .05), ((.2 - i * .14, 0, 1.72 - i * .11 - .012 * i * i), .006)]), ['chest'] if i < 2 else ['spine'] if i < 4 else ['root']) for i in range(6)]
    r.add(B, bone, .012, .007, .05, 2)
    r.add([(ball((.86, q * .092, 1.235), .034, (1.2, .6, .9)), ['head']) for q in (1, -1)] + [(ball((1.06, 0, 1.075), .022, (.6, 1.3, .9)), ['head'])], dark, 0); r.add([(ball((.88, 0, 1.03), .05, (1.7, .8, .35)), ['jaw'])], gore, .009, .002)
    def walk(t):  # knuckles, then feet; the whole weight rolls
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (.05 * sin(2 * p), .07 * g, .1 * g), 'spine': (-.04 * sin(2 * p), 0, -.1 * g), 'chest': (.05 * sin(2 * p + 1), .08 * g, -.06 * g), 'neck': (-.06 * sin(2 * p), 0, .08 * g), 'head': (-.05 * sin(2 * p + 1), 0, .06 * g), 'jaw': (-.12, 0, 0),
            'armU+': (.55 * g, .06, 0), 'armL+': (.4 * max(0, c), 0, 0), 'hand+': (-.5 * max(0, c), 0, 0), 'armU-': (-.55 * g, -.06, 0), 'armL-': (.4 * max(0, -c), 0, 0), 'hand-': (-.5 * max(0, -c), 0, 0), 'legU+': (-.5 * g, 0, 0), 'legL+': (-.5 * max(0, -c), 0, 0), 'legU-': (.5 * g, 0, 0), 'legL-': (-.5 * max(0, c), 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'chest': (.03 * sin(p), 0, 0), 'neck': (.05 * sin(p), 0, .22 * sin(p)), 'head': (.04 * sin(p + 1), .08 * sin(p), .2 * sin(p)), 'jaw': (-.08 - .06 * sin(p), 0, 0), 'hand+': (.1 * sin(p), 0, 0)}
    def lunge(t):  # rears, then both fists come down
        up = sin(min(1, t * 2) * pi / 2) * (1 - ease(max(0, t * 2 - 1))); d = ease(max(0, t * 2 - 1)); return {'root': (.5 * up - .1 * d, 0, 0), 'spine': (.2 * up - .15 * d, 0, 0), 'chest': (.15 * up - .15 * d, 0, 0), 'neck': (-.2 * up, 0, 0), 'head': (-.2 * up + .1 * d, 0, 0), 'jaw': (-.9 * max(up, d * .6), 0, 0), 'armU+': (2.1 * up + .75 * d, .25 * up, 0), 'armU-': (1.9 * up + .75 * d, -.25 * up, 0), 'armL+': (.5 * up, 0, 0), 'armL-': (.5 * up, 0, 0), 'legU+': (-.35 * up, 0, 0), 'legU-': (-.25 * up, 0, 0)}
    return r, dict(px=224, units=3.4, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 10, walk, 8, 2.4), 'lunge': (6, 12, lunge, 8)}), {'eyes': [.87, .09, 1.235]}

def hoarder():  # one hunched lump: a pot belly on short legs, a ragged shawl knotted over both the back and the sack on it, a big lowered head
    skin = mat('hskin', (.2, .16, .12), (.52, .43, .33), 10, .5, .1); sack = mat('sack', (.07, .05, .03), (.27, .2, .125), 18, 1.); shawl = mat('shawl', (.05, .035, .03), (.2, .13, .1), 22, .9); rope = mat('rope', (.2, .15, .08), (.45, .36, .2), 30, .6); brass = mat('hbrass', (.3, .17, .04), (.7, .47, .15), 12, .2); iron = mat('hiron', (.06, .06, .065), (.2, .2, .21), 16, .3); eye = mat('heye', (.5, .45, .3), (.85, .8, .6), 6, 0)
    r = Rig(sided({'root': (None, (-.08, 0, .4), (.0, 0, .5)), 'chest': ('root', (.0, 0, .52), (.2, 0, .74)), 'sack': ('chest', (-.1, 0, .7), (-.26, 0, 1.0)), 'neck': ('chest', (.22, 0, .76), (.36, 0, .8)), 'head': ('neck', (.38, 0, .8), (.62, 0, .72)), 'dangle': ('sack', (-.3, .26, .76), (-.32, .3, .48)),
        'armU+': ('chest', (.16, .2, .72), (.24, .32, .48)), 'armL+': ('armU+', (.24, .32, .48), (.48, .25, .32)), 'hand+': ('armL+', (.48, .25, .32), (.64, .21, .24)), 'legU+': ('root', (-.06, .13, .36), (.06, .18, .22)), 'legL+': ('legU+', (.06, .18, .22), (-.04, .18, .05)), 'foot+': ('legL+', (-.04, .18, .05), (.16, .19, .02))}))
    P = [(chain([((-.12, 0, .36), .17), ((.0, 0, .46), (.21, .23)), ((.09, 0, .6), (.2, .22)), ((.19, 0, .74), (.15, .17)), ((.3, 0, .79), .11), ((.4, 0, .81), .1)]), ['root', 'chest', 'neck']), (ball((.46, 0, .82), .145, (1.1, .95, .95)), ['head']), (chain([((.5, 0, .78), .1), ((.62, 0, .73), .065), ((.71, 0, .69), .028)]), ['head'])]
    for q, k in SIDES:
        P += [(chain([((.14, q * .16, .73), .1), ((.2, q * .27, .62), .07), ((.24, q * .32, .48), .058), ((.37, q * .29, .4), .05), ((.48, q * .25, .32), .042)]), ['armU' + k, 'armL' + k]), (chain([((-.08, q * .11, .36), .12), ((.05, q * .17, .23), .08), ((-.02, q * .18, .1), .055), ((.0, q * .185, .045), .05), ((.15, q * .195, .03), .035)]), ['legU' + k, 'legL' + k, 'foot' + k]), (chain([((.42, q * .11, .88), .045), ((.34, q * .22, .95), .032), ((.27, q * .29, .97), .006)]), ['head'])]
        for f in range(4): P.append((chain([((.48, q * (.225 + f * .02), .32), .024), ((.59, q * (.18 + f * .04), .28), .018), ((.66, q * (.17 + f * .04), .18), .006)]), ['hand' + k]))
    r.add(P, skin, .012, .006, .04, 3)
    S = [(ball((-.24, 0, .88), .27, (1., 1.12, 1.)), ['sack', 'chest'])] + [(ball((-.24 + .2 * cos(i * 1.9), .24 * sin(i * 1.9), .86 + .14 * sin(i * 2.7)), .11), ['sack']) for i in range(9)] + [(chain([((-.2, 0, 1.1), .12), ((-.14, 0, 1.2), .06), ((-.1, 0, 1.26), .085)]), ['sack'])]
    r.add(S, sack, .013, .016, .045, 2)
    W = [(chain([((.27, 0, .9), .075), ((.12, 0, .92), .11), ((-.04, 0, .94), .1)]), ['chest'])]  # over the shoulders and round the foot of the sack, so back and load are one shape
    for q, k in SIDES:
        W += [(chain([((.27, q * .06, .87), .07), ((.2, q * .18, .8), .08), ((.05, q * .25, .72), .09), ((-.14, q * .27, .66), .1), ((-.32, q * .16, .62), .1), ((-.38, 0, .62), .1)]), ['chest', 'sack'])]
        for i in range(5): x, y = .06 - i * .1, .26 - .03 * max(0, i - 2) ** 2; W.append((chain([((x, q * y, .66), .065), ((x - .01, q * (y + .015), .5), .05), ((x - .03, q * (y + .01), .36 - .05 * (i % 2)), .014)]), ['chest', 'root']))
    r.add(W, shawl, .012, .012, .05, 2)
    r.add([(chain([((-.17 + .085 * cos(a), .085 * sin(a), 1.18), .02) for a in [i / 8 * 2 * pi for i in range(9)]]), ['sack']), (chain([((.31, .05, .86), .03), ((.33, 0, .82), .035), ((.31, -.05, .86), .03)]), ['chest'])], rope, .008, .003)
    r.add([(tube((-.32, .3, .76), (-.32, .32, .6), .008), ['dangle']), (tube((-.32, .28, .57), (-.32, .36, .57), .04), ['dangle']), (chain([((-.32, .32, .6), .015), ((-.3, .33, .42), .015), ((-.25, .33, .43), .012)]), ['dangle'])] + [(tube((-.38, -.24, .92), (-.54, -.32, 1.06), .042), ['sack'])], brass, 0)
    r.add([(tube((-.3, -.08, 1.06), (-.42, -.16, 1.3), .034), ['sack']), (tube((-.41, -.155, 1.28), (-.45, -.18, 1.35), .055), ['sack'])], iron, 0)
    r.add([(ball((.575, q * .075, .845), .028), ['head']) for q in (1, -1)], eye, 0)
    def walk(t):  # small quick steps, the sack swaying behind the beat
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (0, .05 * g, .08 * g), 'chest': (.04 * sin(2 * p), -.04 * g, -.06 * g), 'sack': (.05 * sin(2 * p - 1), .13 * sin(p - .9), 0), 'dangle': (.3 * sin(p), .3 * sin(p - 1), 0), 'head': (.05 * sin(2 * p), 0, .12 * sin(p + 1)), 'legU+': (.55 * g, 0, 0), 'legL+': (-.6 * max(0, c), 0, 0), 'legU-': (-.55 * g, 0, 0), 'legL-': (-.6 * max(0, -c), 0, 0), 'armU+': (.3 + .12 * c, 0, 0), 'armU-': (.3 - .12 * c, 0, 0), 'armL+': (.35, 0, 0), 'armL-': (.35, 0, 0), 'hand+': (.2 * g, 0, 0), 'hand-': (-.2 * g, 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'sack': (0, .04 * sin(p), 0), 'dangle': (0, .15 * sin(p), 0), 'neck': (.1, 0, .3 * sin(p)), 'head': (.05, .15 * sin(p), .35 * sin(p)), 'armU+': (.3, 0, 0), 'armL+': (.4 + .1 * sin(p), 0, 0), 'hand+': (.3 * sin(p), 0, 0), 'armU-': (.35, 0, 0), 'armL-': (.4 - .1 * sin(p), 0, 0), 'hand-': (-.3 * sin(p), 0, 0)}
    def lunge(t): e = snap(t); return {'root': (-.2 * e, 0, 0), 'chest': (-.3 * e, 0, 0), 'neck': (.4 * e, 0, 0), 'armU+': (.7 * e, 0, 0), 'armU-': (.7 * e, 0, 0), 'hand+': (-.4 * e, 0, 0), 'hand-': (-.4 * e, 0, 0), 'sack': (-.1 * e, 0, 0)}
    return r, dict(px=160, units=2.3, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 10, walk, 8, 1.1), 'lunge': (5, 10, lunge, 8)}), {'eyes': [.585, .075, .845]}

def grid(rows, m='g'):  # a surface through rows of points
    n = len(rows[0]); me = bpy.data.meshes.new(m); me.from_pydata([p for r in rows for p in r], [], [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n - 1)])
    o = bpy.data.objects.new(m, me); sc.collection.objects.link(o); return o
def vigil():  # one great eyeball that rolls. Across the middle of the eye it is split, and the split is a mouth
    R, Z = .42, .42; white = mat('vwhite', (.62, .42, .33), (.93, .86, .7), 5, .25, .25); vein = mat('vvein', (.3, .02, .02), (.55, .07, .06), 12, .2); iris = mat('viris', (.16, .1, .01), (.72, .5, .06), 26, .3); ring = mat('vring', (.05, .02, .01), (.14, .06, .02), 20, .2)
    pupil = mat('vpupil', (.004, .003, .003), (.012, .01, .01), 5, 0); meat = mat('vmeat', (.12, .006, .01), (.42, .05, .05), 9, .7, .1); fang = mat('vfang', (.55, .47, .3), (.9, .84, .66), 16, .15); tongue = mat('vtongue', (.3, .04, .06), (.62, .16, .17), 18, .6, .15)
    r = Rig({'root': (None, (0, 0, Z), (.1, 0, Z)), 'up': ('root', (-.3, 0, Z), (.3, 0, Z + .3)), 'lo': ('root', (-.3, 0, Z), (.3, 0, Z - .3)), 'lick': ('lo', (-.12, 0, Z - .16), (.25, 0, Z - .12))})
    halves = (('up', 1), ('lo', -1)); on = lambda a, b, q, k: (k * cos(a), k * sin(a) * cos(b), Z + q * k * sin(a) * sin(b))  # a: angle from where it looks, b: round that, 0..pi in each half
    lump = lambda a, b: 1 + .035 * sin(a * 3.1 + b * 2) * sin(b * 3 + 1) * max(0, a - .9)
    def dome(q, k, squash=1): return [[(x, y, Z + q * abs(z - Z) * squash) for x, y, z in (on(a, b, q, k * (lump(a, b) if squash == 1 else 1)) for b in [i / 28 * pi for i in range(29)])] for a in [j / 32 * pi for j in range(33)]]
    def split(shapes, m):  # each half on its own, or the two would be sewn together where they meet
        for n, _ in halves: r.add([p for p in shapes if p[1] == [n]], m, 0)
    split([(grid(dome(q, R)), [n]) for n, q in halves], white)
    split([(grid(dome(q, R - .03, .8)), [n]) for n, q in halves] + [(grid([[(k * cos(t), k * sin(t), Z + q * .002) for t in [i / 40 * 2 * pi for i in range(41)]] for k in (R - .005, R - .055)]), [n]) for n, q in halves], meat)
    bulge = lambda a: R + .012 + .045 * max(0, 1 - (a / .66) ** 2)
    def cap(lo, hi, lift): return [(grid([[on(a, b, q, bulge(a) + lift) for b in [i / 24 * pi for i in range(25)]] for a in [lo + (hi - lo) * j / 8 for j in range(9)]]), [n]) for n, q in halves]
    split(cap(.56, .68, 0), ring); split(cap(.24, .57, .001), iris); split(cap(0, .26, .003), pupil)
    V = []
    for i in range(15):  # veins creep from the back towards the iris
        b0 = (i + .5) / 15 * 2 * pi; q = 1 if b0 < pi else -1; b0 = b0 % pi; pts = []
        for j in range(8): a = 2.75 - j * (.23 + .03 * sin(i * 3)); pts.append((on(a, min(pi - .08, max(.08, b0 + .13 * sin(j * 1.9 + i * 2.7))), q, R * lump(a, b0) + .002), .013 - .0012 * j))
        V.append((chain(pts), ['up' if q > 0 else 'lo']))
        k = 3 + i % 3; a = 2.75 - k * .23; V.append((chain([(pts[k][0], .008), (on(a - .2, min(pi - .08, max(.08, b0 + .3 * (1 if i % 2 else -1))), q, R + .002), .006), (on(a - .42, min(pi - .08, max(.08, b0 + .38 * (1 if i % 2 else -1))), q, R), .003)]), ['up' if q > 0 else 'lo']))
    split(V, vein)
    F = []
    for n, q in halves:
        for i in range(15):  # teeth all round the front, long ones where it looks
            t = ((i + (.5 if q > 0 else 0)) / 14 - .5) * 2 * 1.9; long = .1 + .1 * max(0, cos(t)) + .025 * sin(i * 2.6 + q); x, y = (R - .04) * cos(t), (R - .04) * sin(t)
            F.append((chain([((x, y, Z + q * .03), .036), ((x * .97, y * .97, Z - q * long * .5), .023), ((x * .9, y * .9, Z - q * long), .003)]), [n]))
    split(F, fang)
    r.add([(chain([((-.2, 0, Z - .2), .07), ((-.02, 0, Z - .17), .075), ((.16, .02, Z - .13), .06), ((.29, .0, Z - .13), .035)]), ['lick'])], tongue, .012, .006, .04)
    roll = lambda t: {'root': (-t * 2 * pi, 0, .08 * sin(t * 2 * pi))}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'root': (.07 * sin(p * 2), 0, .3 * sin(p))}  # it looks about
    def bite(t): e = ease(min(1, t * 1.5)); return {'root': (.12 * e, 0, 0), 'up': (.98 * e, 0, 0), 'lo': (-.3 * e, 0, 0), 'lick': (.35 * e, 0, .25 * sin(t * 5))}
    def cower(t): i = round(t * 3); return {'root': (-.75 + (.05, -.06, .03, -.04)[i], (.07, -.05, -.08, .06)[i], (.1, -.08, .06, -.11)[i]), 'up': (.1 * (i % 2), 0, 0)}  # its eye pressed to the floor, shaking
    return r, dict(px=160, units=1.75, anims={'freeze': (4, 1.4, idle, 8), 'walk': (12, 10, roll, 8, 2.6), 'lunge': (5, 15, bite, 8), 'cower': (4, 15, cower, 8)}), {}

PEOPLE = {'survivor' + ('-' + k if k else '') + ('-f' if b == 'f' else ''): (k, b) for b in 'mf' for k in (None, 'chunk', 'swim', 'sneak', 'chunk-sneak')}  # survivor, survivor-chunk-sneak-f and so on
CAST = {**{n: (lambda k=k, b=b: survivor(k, b)) for n, (k, b) in PEOPLE.items()}, 'weeper': weeper, 'hound': hound, 'moth': moth, 'shade': shade, 'wick': wick, 'clicker': clicker, 'scout': scout, 'gloom': gloom, 'serpent': serpent, 'dread': dread, 'patience': patience, 'bloodgill': bloodgill, 'siltclaw': siltclaw, 'spider': spider, 'beetle': beetle, 'warden': warden, 'hoarder': hoarder}

# ---- the Phanthom, the Angler, the Snatcher and the Ghoulcub ----
def phanthom():  # a gaunt cat that is coming apart: high shoulders, tall tufted ears, and a coat that frays into trailing rags of shadow
    coat = mat('pcoat', (.012, .013, .014), (.13, .135, .14), 10, .6); rag = mat('prag', (.05, .055, .06), (.3, .32, .33), 22, .9); mask = mat('pmask', (.2, .2, .19), (.6, .6, .56), 14, .5); fang = mat('pfang', (.6, .56, .48), (.88, .85, .75), 12, .1)
    J = {'root': (None, (-.1, 0, .62), (.1, 0, .64)), 'hips': ('root', (-.2, 0, .6), (-.5, 0, .54)), 'chest': ('root', (.08, 0, .66), (.36, 0, .72)), 'neck': ('chest', (.36, 0, .7), (.56, 0, .62)), 'head': ('neck', (.56, 0, .62), (.8, 0, .54)), 'jaw': ('head', (.6, 0, .55), (.78, 0, .47)),
        'fU+': ('chest', (.3, .11, .62), (.24, .14, .32)), 'fL+': ('fU+', (.24, .14, .32), (.32, .14, .03)), 'bU+': ('hips', (-.44, .1, .5), (-.3, .14, .3)), 'bL+': ('bU+', (-.3, .14, .3), (-.54, .14, .18)), 'bF+': ('bL+', (-.54, .14, .18), (-.42, .14, .02)),
        't1': ('hips', (-.54, 0, .54), (-.86, 0, .36)), 't2': ('t1', (-.86, 0, .36), (-1.25, 0, .42)), 'r1': ('chest', (.2, 0, .8), (-.1, 0, .84)), 'r2': ('hips', (-.3, 0, .66), (-.62, 0, .72)), 'u+': ('chest', (.1, .1, .5), (-.05, .14, .26))}
    r = Rig(sided(J))
    P = [(chain([((-.52, 0, .54), .085), ((-.34, 0, .57), .1), ((-.12, 0, .61), .072), ((.12, 0, .65), .11), ((.28, 0, .72), .135), ((.42, 0, .68), .1), ((.56, 0, .62), .07)]), ['hips', 'root', 'chest', 'neck']),
         (ball((.62, 0, .62), .118, (1., 1.02, .92)), ['head']), (chain([((.67, 0, .59), .07), ((.76, 0, .565), .052)]), ['head']), (chain([((.62, 0, .54), .036), ((.76, 0, .485), .022)]), ['jaw']),
         (chain([((-.52, 0, .54), .04), ((-.7, 0, .43), .03), ((-.86, 0, .36), .026), ((-1.02, 0, .37), .018), ((-1.15, 0, .4), .008)]), ['t1', 't2'])]
    for q, k in SIDES:
        P += [(chain([((.28, q * .09, .68), .085), ((.25, q * .13, .46), .046), ((.24, q * .14, .32), .032), ((.29, q * .14, .16), .025), ((.32, q * .14, .05), .032), ((.42, q * .14, .025), .03)]), ['fU' + k, 'fL' + k]),
              (chain([((-.42, q * .09, .52), .09), ((-.33, q * .13, .39), .055), ((-.31, q * .14, .3), .034), ((-.46, q * .14, .22), .025), ((-.54, q * .14, .17), .026), ((-.47, q * .14, .07), .024), ((-.37, q * .14, .025), .032)]), ['bU' + k, 'bL' + k, 'bF' + k]),
              (chain([((.57, q * .065, .68), .036), ((.53, q * .1, .82), .022), ((.5, q * .115, .93), .003)]), ['head'])]
    r.add(P, coat, .011, .006, .05, 3)
    R = []  # rags: streaming back from the shoulders and hips, and hanging under the belly
    for i in range(9): a = (i - 4) / 4; R.append((chain([((.34 - .05 * (i % 3), a * .12, .8 - .1 * abs(a)), .034), ((.16 - .05 * (i % 2), a * .165, .77 - .17 * abs(a)), .024), ((-.04 - .06 * (i % 3), a * .18, .74 - .27 * abs(a)), .002)]), ['r1']))
    for i in range(6): a = (i - 2.5) / 2.5; R.append((chain([((-.18 - .05 * (i % 2), a * .08, .66 - .06 * abs(a)), .026), ((-.36, a * .13, .64 - .12 * abs(a)), .018), ((-.54 - .05 * (i % 3), a * .15, .58 - .17 * abs(a)), .002)]), ['r2']))
    for q, k in SIDES: R += [(chain([((.26 - i * .13, q * .1, .56 - .01 * i), .035), ((.2 - i * .14, q * .13, .42), .02), ((.1 - i * .15, q * .13, .28 + .03 * (i % 2)), .003)]), ['u' + k]) for i in range(5)]
    R += [(chain([((-.84, 0, .36), .024), ((-1.02, y, .4 + z), .016), ((-1.28, y * 2.6, .42 + z * 2.4), .002)]), ['t2']) for y, z in ((-.05, .02), (.05, .03), (0, -.03), (.02, .07))]
    r.add(R, rag, .009, .008, .03, 2)
    r.add([(ball((.725, 0, .6), .05, (1.2, .9, .6)), ['head']), (ball((.655, 0, .67), .055, (1.1, 1.3, .6)), ['head'])], mask, .008, .004, .03, 2)
    r.add([(chain([((x, q * .026, .535), .01), ((x + .006, q * .028, .455), .002)]), ['head']) for x in (.725, .765) for q in (1, -1)], fang, 0)
    def rags(t, k, up=0): p = t * 2 * pi; return {'r1': (.14 * k * sin(p) - up, .1 * k * sin(p + 1), .1 * k * sin(p + 2)), 'r2': (.16 * k * sin(p - 1) - up, .1 * k * sin(p), .12 * k * sin(p + 1)), 'u+': (.2 * k * sin(p), .1 * k * sin(p + 2), 0), 'u-': (.2 * k * sin(p + 2), .1 * k * sin(p), 0)}
    def walk(t):  # low, head under its shoulders, one paw at a time
        p = t * 2 * pi; d = {**rags(t, 1), 'root': (.02 * sin(2 * p), .03 * sin(p), 0), 'chest': (-.06 + .03 * sin(2 * p + 1), 0, .05 * sin(p)), 'neck': (-.16, 0, -.05 * sin(p)), 'head': (.16, 0, 0), 't1': (.1 * sin(p), 0, .2 * sin(p)), 't2': (.2 * sin(p + 1), 0, .3 * sin(p - 1))}
        for i, k in enumerate(('+', '-')):
            a = p + i * pi; d['fU' + k] = (.5 * sin(a), 0, 0); d['fL' + k] = (-.7 * max(0, cos(a)), 0, 0); b = a + 1.9; d['bU' + k] = (.45 * sin(b), 0, 0); d['bL' + k] = (.3 * max(0, cos(b)), 0, 0); d['bF' + k] = (-.45 * max(0, cos(b)), 0, 0)
        return d
    def watch(t): p = t / (4 / 6) * 2 * pi; return {**rags(t / (4 / 6), .8), 'chest': (-.12, 0, 0), 'fU+': (.3, 0, 0), 'fL+': (-.25, 0, 0), 'neck': (-.12, 0, .06 * sin(p)), 'head': (.18, .08 * sin(p), 0), 't1': (.1, 0, .3 * sin(p)), 't2': (.2, 0, .4 * sin(p - 1))}
    def lunge(t): e = ease(min(1, t * 1.5)); b = snap(t); return {**rags(t, .5, .25 * e), '_z': .22 * b, 'root': (.4 * b, 0, 0), 'neck': (.15 * e, 0, 0), 'head': (.2 * e, 0, 0), 'jaw': (-.95 * b - .1, 0, 0), 'fU+': (1.1 * e, .1, 0), 'fU-': (1. * e, -.1, 0), 'bU+': (-.7 * e, 0, 0), 'bU-': (-.8 * e, 0, 0), 't1': (.4 * e, 0, 0)}
    return r, dict(px=176, units=2.7, anims={'freeze': (4, 3, watch, 8), 'walk': (8, 10, walk, 8, 1.7), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.55, .05, .52]}

def angler():  # one great mouth hauled along by two huge webbed paws, and two lights on stalks. No eyes, no nose, nothing else
    hide = mat('ahide', (.028, .05, .052), (.11, .16, .15), 5, .5, .1); back = mat('aback', (.012, .022, .026), (.05, .08, .085), 7, .5); belly = mat('abelly', (.24, .23, .18), (.46, .43, .33), 9, .3, .1); web = mat('aweb', (.07, .05, .05), (.22, .15, .13), 9, .4, .3); gum = mat('agum', (.14, .012, .02), (.42, .06, .07), 11, .4); fang = mat('afang', (.5, .48, .36), (.86, .83, .66), 14, .2); bulb = mat('abulb', (.95, .75, .4), (1., .92, .65), 6, 0, 0, (.9, .68, .32))
    J = {'root': (None, (-.2, 0, .4), (.1, 0, .4)), 'top': ('root', (-.05, 0, .5), (.55, 0, .7)), 'jaw': ('root', (-.05, 0, .3), (.6, 0, .2)), 'tail': ('root', (-.4, 0, .34), (-.8, 0, .22)), 'fan': ('tail', (-.8, 0, .22), (-1.15, 0, .24)),
        'arm+': ('root', (.0, .32, .5), (.2, .68, .46)), 'fore+': ('arm+', (.2, .68, .46), (.54, .66, .12)), 'fin+': ('fore+', (.54, .66, .12), (.9, .68, .03)), 's1+': ('top', (.14, .16, .82), (.12, .27, 1.2)), 's2+': ('s1+', (.12, .27, 1.2), (.38, .36, 1.42))}
    r = Rig(sided(J))
    # one smooth wedge of a body: all head at the front, tapering to nothing
    body = [(ball((-.04, 0, .48), .37, (1.15, 1.1, .92)), ['root']), (ball((.2, 0, .62), .32, (1.2, 1.2, .6)), ['top']), (chain([((.58, -.24, .57), .04), ((.66, -.1, .62), .05), ((.68, 0, .63), .05), ((.66, .1, .62), .05), ((.58, .24, .57), .04), ((.3, .36, .55), .05)]), ['top']),
            (chain([((-.28, 0, .46), .3), ((-.54, 0, .34), .17), ((-.8, 0, .24), .09), ((-.98, 0, .23), .035)]), ['root', 'tail'])]
    body += [(chain([((.1, q * .14, .76), .06), ((.1, q * .22, 1.0), .032), ((.12, q * .27, 1.2), .024), ((.22, q * .32, 1.37), .019), ((.36, q * .355, 1.42), .016)]), ['s1' + k, 's2' + k]) for q, k in SIDES]
    body += [(chain([((-.04, q * .24, .5), .2), ((.08, q * .5, .5), .13), ((.2, q * .68, .46), .115), ((.34, q * .71, .32), .095), ((.46, q * .69, .21), .085), ((.56, q * .68, .13), .1)]), ['arm' + k, 'fore' + k]) for q, k in SIDES]  # one long muscle, no beads at the joints
    r.add(body, hide, .011, .005, .09, 6)
    r.add([(chain([((.38 - .14 * i, 0, .8 - .012 * i * i), .05 - .004 * i), ((.27 - .16 * i, 0, .97 - .05 * i), .004)]), ['top'] if i < 2 else ['root']) for i in range(6)], back, .008, .003, .04, 1)  # a saw of spines down the back
    r.add([(ball((.2, 0, .26), .31, (1.3, 1.14, .4)), ['jaw']), (chain([((.3, -.34, .3), .05), ((.55, -.22, .27), .055), ((.66, 0, .26), .06), ((.55, .22, .27), .055), ((.3, .34, .3), .05)]), ['jaw'])], belly, .011, .004, .05, 5)
    r.add([(ball((.2, 0, .41), .27, (1.25, 1.12, .5)), ['root'])], gum, 0)
    F, C = [], []
    for q, k in SIDES:
        for f in range(4):
            a = (f - 1.5) * .42; at = lambda d, z: (.58 + d * cos(a), q * .68 + d * sin(a), z)
            F.append((chain([((.55, q * .68, .13), .085), (at(.2, .12), .055), (at(.36, .06), .036)]), ['fin' + k]))
            C.append((chain([(at(.35, .065), .032), (at(.49, .075), .022), (at(.57, .0), .002)]), ['fin' + k]))
        F.append((ball((.68, q * .68, .085), .2, (1., 1.15, .28)), ['fin' + k]))  # the web between the fingers
    for f in range(5): F.append((chain([((-.88, 0, .23), .035), ((-1.2 + .04 * abs(f - 2), (f - 2) * .11, .26 + .03 * f), .006)]), ['fan']))
    F.append((ball((-1.04, 0, .25), .14, (1.1, 1.1, .2)), ['fan'])); r.add(F, web, .008, .003, .03, 2)
    r.add(C, fang, 0)
    # long needle teeth, uneven, longest at the front
    A = [i / 15 * pi - pi / 2 for i in range(16)]; L = lambda i, a: .1 + .14 * cos(a) ** 2 * (1 if i % 2 else .6)
    r.add([(chain([((.23 + .42 * cos(a), .34 * sin(a), .6), .019), ((.28 + .42 * cos(a), .33 * sin(a), .6 - L(i, a)), .002)]), ['top']) for i, a in enumerate(A)]
          + [(chain([((.22 + .44 * cos(a + .1), .35 * sin(a + .1), .29), .019), ((.27 + .44 * cos(a + .1), .34 * sin(a + .1), .29 + L(i + 1, a)), .002)]), ['jaw']) for i, a in enumerate(A[:-1])], fang, 0)
    r.add([(ball((.41, q * .36, 1.41), .075, (1.1, .9, .95)), ['s2' + k]) for q, k in SIDES], bulb, 0)
    def stalks(t, k): p = t * 2 * pi; return {'s1+': (.12 * k * sin(p), .08 * k * sin(p + 1), 0), 's1-': (.12 * k * sin(p + 2), .08 * k * sin(p), 0), 's2+': (.1 * k * sin(p + 1), 0, .25 * k * sin(p)), 's2-': (.1 * k * sin(p), 0, .25 * k * sin(p + 2.5))}
    def walk(t):  # heavy and slow: one paw lifts just clear, reaches, and takes the weight. Elbows stay in
        p = t * 2 * pi; d = {**stalks(t, .7), 'root': (.03 * sin(2 * p), .05 * sin(p), .07 * sin(p)), 'jaw': (.02 - .05 * sin(2 * p), 0, 0), 'tail': (-.02, 0, -.25 * sin(p)), 'fan': (0, 0, -.3 * sin(p - 1))}
        for q, k in SIDES: a = p + (0 if q > 0 else pi); up = max(0, cos(a)); d['arm' + k] = (.32 * sin(a) + .08 * up, .04 * q * up, 0); d['fore' + k] = (.25 * up, 0, 0); d['fin' + k] = (-.3 * up, 0, 0)
        return d
    def idle(t): t /= 4 / 6; p = t * 2 * pi; return {**stalks(t, 1.2), 'jaw': (-.06 - .05 * sin(p), 0, 0), 'top': (.03 * sin(p), 0, 0), 'fan': (0, 0, .2 * sin(p))}
    def charge(t):  # a bound: both paws land together (t 0), it heaves over them, throws them far ahead (t .5) and comes down on them
        p = t * 2 * pi; air = sin(t * pi); reach = -cos(p)  # -1 planted underneath, 1 thrown forward
        d = {'root': (-.16 * sin(p), 0, 0), 'top': (.2 + .3 * air, 0, 0), 'jaw': (-.12 - .3 * air, 0, 0), 'tail': (.3 * sin(p), 0, 0), 'fan': (.35 * sin(p - 1), 0, 0), 's1+': (-.3 - .25 * air, 0, 0), 's1-': (-.3 - .25 * air, 0, 0), 's2+': (-.15 * air, 0, 0), 's2-': (-.15 * air, 0, 0)}
        for q, k in SIDES: d['arm' + k] = (.3 + .75 * reach, -.12 * q * (1 - air), 0); d['fore' + k] = (.15 + .25 * reach + .4 * max(0, -sin(p)), 0, 0); d['fin' + k] = (-.45 * air, 0, 0)
        return d
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (.12 * e, 0, 0), 'top': (.55 * b + .1, 0, 0), 'jaw': (-.3 * b, 0, 0), 's1+': (-.5 * e, 0, 0), 's1-': (-.5 * e, 0, 0), 'arm+': (.5 * b, .1 * e, -.3 * e), 'arm-': (.5 * b, -.1 * e, .3 * e), 'fore+': (.7 * b, 0, 0), 'fore-': (.7 * b, 0, 0), 'tail': (-.1, 0, .2 * b)}
    return r, dict(px=256, units=3.2, foot=.28, leap=True, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 7, walk, 8, .9), 'lunge': (5, 13, lunge, 8), 'charge': (8, 16, charge, 8)}), {'units': 4.7}  # half as big again as it was modelled

def snatcher():  # all you ever see of it: two stretched arms, and a thick tongue hanging between them, out of the dark overhead
    skin = mat('nskin', (.16, .1, .1), (.55, .4, .37), 9, .5, .2); wet = mat('nwet', (.2, .015, .03), (.52, .09, .12), 8, .4); claw = mat('nclaw', (.03, .025, .02), (.2, .16, .12), 16, .3)
    D = [(cos(a), sin(a)) for a in (-.9, -.3, .3, .9, 2.7)]; J = {'g1': (None, (-.06, 0, 6.2), (-.06, 0, 3.4)), 'g2': ('g1', (-.06, 0, 3.4), (-.06, 0, 2.3)), 'g3': ('g2', (-.06, 0, 2.3), (-.02, 0, 1.6)), 'g4': ('g3', (-.02, 0, 1.6), (.12, 0, 1.15))}
    for q, k in SIDES:
        y = q * .36; J |= {'a1' + k: (None, (0, q * .16, 6.2), (0, q * .3, 3.4)), 'a2' + k: ('a1' + k, (0, q * .3, 3.4), (.02, y, 2.5)), 'a3' + k: ('a2' + k, (.02, y, 2.5), (.04, y, 1.75)), 'hand' + k: ('a3' + k, (.04, y, 1.75), (.07, y, 1.45))}
        for i, (u, v) in enumerate(D): J[f'f{i}{k}'] = ('hand' + k, (.06 + u * .1, y + v * .1, 1.52), (.07 + u * .27, y + v * .27, 1.28)); J[f'n{i}{k}'] = (f'f{i}{k}', (.07 + u * .27, y + v * .27, 1.28), (.07 + u * .2, y + v * .2, .9))
    r = Rig(J); P, N = [], []
    for q, k in SIDES:
        y = q * .36; P += [(chain([((0, q * .1, 6.3), .1), ((-.03, q * .18, 5.0), .075), ((.03, q * .26, 3.8), .06), ((-.03, q * .32, 3.1), .046), ((.03, y, 2.5), .052), ((-.01, y, 2.1), .046), ((.04, y, 1.75), .066)]), ['a1' + k, 'a2' + k, 'a3' + k]), (ball((.06, y, 1.56), .15, (1.05, 1.05, .8)), ['hand' + k])] + [(ball((.02 * sin(i * 2), q * (.2 + .024 * min(i, 9) - .06), 5.4 - i * .24), .066, (1, 1, .5)), ['a1' + k, 'a2' + k, 'a3' + k]) for i in range(14)]
        P += [(chain([((.06 + u * .09, y + v * .09, 1.52), .054), ((.07 + u * .23, y + v * .23, 1.38), .04), ((.07 + u * .28, y + v * .28, 1.26), .043), ((.07 + u * .28, y + v * .28, 1.1), .03)]), [f'f{i}{k}', f'n{i}{k}']) for i, (u, v) in enumerate(D)]
        N += [(chain([((.07 + u * .28, y + v * .28, 1.13), .034), ((.07 + u * .3, y + v * .3, .98), .024), ((.07 + u * .17, y + v * .17, .78), .002)]), [f'n{i}{k}']) for i, (u, v) in enumerate(D)]
    r.add(P, skin, .012, .007, .035, 3); r.add(N, claw, 0)
    r.add([(chain([((-.05, 0, 6.3), .17), ((-.03, -.02, 5.0), .15), ((-.09, .02, 3.9), .125), ((-.04, -.02, 3.1), .115), ((-.08, .02, 2.4), .12), ((-.05, 0, 1.95), (.1, .135)), ((0, 0, 1.6), (.08, .14)), ((.08, 0, 1.3), (.055, .11)), ((.16, 0, 1.12), (.02, .035))]), ['g1', 'g2', 'g3', 'g4'])] + [(ball((.0 + .05 * (i % 2), .05 * sin(i * 2.3), 2.3 - i * .12), .034), ['g2', 'g3', 'g4']) for i in range(8)], wet, .012, .006, .03)
    def dangle(t, k, reach=0, open_=0, grab=0):  # reach: how far down it has stretched, 0..1. grab: the arms swing together
        p = t * 2 * pi; d = {'_z': .8 - .62 * reach, 'g1': (.03 * k * sin(p + 2), .02 * k * sin(p), 0), 'g2': (.06 * k * sin(p + 1), .06 * k * sin(p - .5), 0), 'g3': (.16 * k * sin(p), .12 * k * sin(p - 1), 0), 'g4': (.35 * k * sin(p - .8) + .3 * reach, .1 * k * sin(p - 1.6), 0)}
        for q, k2 in SIDES:
            a = p + (0 if q > 0 else 2.2); d |= {'a1' + k2: (.03 * k * sin(a), .02 * k * sin(a + 1) - .06 * q * open_ + .08 * q * grab, 0), 'a2' + k2: (.05 * k * sin(a - .7), .05 * k * sin(a + .4), 0), 'a3' + k2: (.08 * k * sin(a - 1.1), .07 * k * sin(a) - .1 * q * open_ + .14 * q * grab, 0), 'hand' + k2: (.1 * k * sin(a - 1.2), 0, .3 * k * sin(a))}
            for i, (u, v) in enumerate(D): w = .14 * k * sin(a + i) + open_; d[f'f{i}{k2}'] = (u * w, v * w, 0); d[f'n{i}{k2}'] = (u * w * .6, v * w * .6, 0)
        return d
    return r, dict(px=256, units=5.4, anims={'fly': (8, 6, lambda t: dangle(t, 1), 8), 'wind': (6, 6, lambda t: dangle(t * .5, 1 - t * .6, .75 * ease(t), .8 * ease(t)), 8), 'lunge': (5, 14, lambda t: dangle(0, .3, .75 + .25 * snap(t), .8 - 1.5 * ease(min(1, t * 1.6)), ease(min(1, t * 1.6))), 8)}), {'hangs': .22}

def ghoulcub():  # a koala that died hungry: small, grey as ash, all head and claws, with somebody's blood down its front
    fur = mat('gfur', (.05, .053, .055), (.3, .31, .31), 24, 1.); hide = mat('ghide', (.1, .1, .085), (.36, .36, .31), 9, .9); nose = mat('gnose', (.004, .004, .005), (.03, .028, .03), 10, .5); blood = mat('gblood', (.05, .002, .002), (.3, .012, .01), 13, .4); claw = mat('gclaw', (.05, .04, .03), (.3, .26, .2), 14, .3); fang = mat('gfang', (.4, .34, .2), (.82, .74, .5), 12, .2); bone = mat('gbone', (.3, .26, .18), (.7, .64, .5), 16, .5); eye = mat('geye', (.5, .52, .46), (.8, .82, .74), 6, 0)
    J = {'root': (None, (-.1, 0, .28), (-.05, 0, .45)), 'chest': ('root', (-.05, 0, .47), (.04, 0, .66)), 'head': ('chest', (.04, 0, .7), (.3, 0, .82)), 'jaw': ('head', (.14, 0, .7), (.36, 0, .64)), 'armU+': ('chest', (.03, .17, .6), (.14, .27, .42)), 'armL+': ('armU+', (.14, .27, .42), (.3, .24, .24)), 'paw+': ('armL+', (.3, .24, .24), (.42, .23, .13)),
        'legU+': ('root', (-.08, .13, .26), (.1, .2, .17)), 'legL+': ('legU+', (.1, .2, .17), (-.0, .2, .06)), 'foot+': ('legL+', (.0, .2, .05), (.18, .21, .03))}
    r = Rig(sided(J))
    P = [(ball((-.1, 0, .33), .225, (1, 1.06, 1.05)), ['root']), (ball((-.02, 0, .54), .18, (.95, 1.1, 1.1)), ['chest', 'root']), (ball((.12, 0, .86), .215, (1., 1.12, .95)), ['head']), (ball((.27, 0, .775), .11, (1., 1.15, .75)), ['head'])]
    for q, k in SIDES:
        P += [(ball((.06, q * .3, 1.02 if q > 0 else .98), .175 if q > 0 else .15, (.4, 1, 1)), ['head']), (chain([((.0, q * .15, .6), .085), ((.08, q * .23, .5), .062), ((.14, q * .27, .42), .054), ((.22, q * .255, .33), .05), ((.3, q * .24, .24), .05), ((.36, q * .235, .19), .055)]), ['armU' + k, 'armL' + k, 'paw' + k]),
              (chain([((-.08, q * .12, .27), .1), ((.05, q * .19, .19), .075), ((.02, q * .2, .11), .056), ((.0, q * .2, .06), .05), ((.13, q * .21, .04), .045)]), ['legU' + k, 'legL' + k, 'foot' + k])]
        P += [(chain([((.05, q * (.38 + .03 * i), 1.12 - .07 * i), .03), ((.03, q * (.49 + .025 * i), 1.17 - .11 * i), .003)]), ['head']) for i in range(4)]  # tufts on the ears
    for i in range(22): a = i * 2.4; z = .24 + .02 * i; b = .19 + .03 * sin(i * 1.3); P.append((chain([((-.08 + b * cos(a), b * sin(a), z), .03), ((-.1 + (b + .06) * cos(a), (b + .06) * sin(a), z - .08), .003)]), ['root'] if z < .45 else ['chest']))
    r.add(P, fur, .011, .016, .02, 2)
    r.add([(ball(at, w, (1, .9, 1)), [k]) for at, w, k in [((-.12, .08, .56), .115, 'chest'), ((-.17, -.09, .36), .15, 'root'), ((.03, -.1, .97), .1, 'head'), ((.27, 0, .8), .1, 'head')]] + [(ball((.1, q * .305, 1.01), .125 if q > 0 else .1, (.35, 1, 1)), ['head']) for q, _ in SIDES] + [(chain([((.12, -.11, .72), .03), ((.27, -.08, .665), .032), ((.33, 0, .65), .034), ((.27, .08, .665), .032), ((.12, .11, .72), .03)]), ['jaw'])], hide, .01, .02, .04, 2)  # mange
    r.add([(ball((.365, 0, .845), .06, (.6, .85, 1.35)), ['head'])] + [(ball((.268, q * .1, .905), .045, (.7, 1, 1)), ['head']) for q, _ in SIDES], nose, 0)
    r.add([(ball((.295, q * .1, .905), .017, (.7, 1, 1)), ['head']) for q, _ in SIDES], eye, 0)
    r.add([(ball((.26, 0, .715), .1, (1.15, 1.05, .4)), ['head']), (ball((.33, 0, .655), .055, (.9, 1.7, .75)), ['jaw']), (ball((.3, .06, .745), .06, (.9, 1, .7)), ['head']), (ball((.27, -.09, .75), .055, (.9, 1, .9)), ['head'])] + [(chain([((.335, y, .65), .018), ((.33, y * 1.1, .65 - l), .005)]), ['jaw']) for y, l in ((-.06, .07), (-.01, .11), (.05, .06))] + [(ball((.12, .02, .57), .085, (.6, 1.2, 1.5)), ['chest'])] + [(chain([((.4, q * (.235 + f * .03), .185), .02), ((.47, q * (.235 + f * .045), .14), .014)]), ['paw' + k]) for q, k in SIDES for f in (-1.5, -.5, .5)], blood, .008, .01, .025, 2)
    r.add([(chain([((.25 + .1 * cos(a), .1 * sin(a), .735), .014), ((.265 + .1 * cos(a), .1 * sin(a), .735 - (.085 if .4 < abs(a) < .8 else .05)), .002)]), ['head']) for a in (-1.2, -.6, -.2, .2, .6, 1.2)] + [(chain([((.24 + .1 * cos(a), .09 * sin(a), .665), .012), ((.25 + .1 * cos(a), .09 * sin(a), .73), .002)]), ['jaw']) for a in (-.95, -.45, 0, .45, .95)], fang, 0)
    r.add([(chain([((.15 - .02 * i, -.05, .62 - .055 * i), .009), ((.1, -.17, .63 - .055 * i), .012), ((-.02, -.215, .64 - .055 * i), .009)]), ['chest']) for i in range(4)] + [(ball((-.215 - .06 * (i < 2), 0, .38 + .075 * i), .026), ['root'] if i < 2 else ['chest']) for i in range(4)], bone, 0)
    r.add([(chain([((.38, q * (.235 + f * .03), .19), .016), ((.47, q * (.235 + f * .045), .14), .013), ((.5, q * (.235 + f * .05), .03), .002)]), ['paw' + k]) for q, k in SIDES for f in (-1.5, -.5, .5, 1.5)] + [(chain([((.14, q * (.21 + f * .035), .04), .013), ((.23, q * (.21 + f * .045), .015), .002)]), ['foot' + k]) for q, k in SIDES for f in (-1, 0, 1)], claw, 0)
    def sit(t):  # slumped like a toy somebody dropped, head lolling
        p = t / (4 / 6) * 2 * pi; return {'root': (.1, .02 * sin(p), 0), 'chest': (-.2 + .03 * sin(p), 0, 0), 'head': (-.12 + .04 * sin(p), .16 + .05 * sin(p), 0), 'jaw': (-.35 - .1 * sin(p), 0, 0), 'legU+': (.9, .3, 0), 'legU-': (.9, -.3, 0), 'legL+': (.6, 0, 0), 'legL-': (.6, 0, 0), 'armU+': (-.2, -.05, 0), 'armU-': (-.2, .05, 0)}
    def walk(t):  # scrabbles on all fours, head up, mouth open
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (-.8 + .08 * sin(2 * p), .1 * g, 0), 'chest': (-.1, 0, .14 * g), 'head': (.85, .08 * g, -.1 * g), 'jaw': (-.4 - .15 * g, 0, 0), 'armU+': (.85 + .6 * g, 0, 0), 'armU-': (.85 - .6 * g, 0, 0), 'armL+': (.1 - .4 * max(0, c), 0, 0), 'armL-': (.1 - .4 * max(0, -c), 0, 0), 'legU+': (.7 - .6 * g, 0, 0), 'legU-': (.7 + .6 * g, 0, 0), 'legL+': (-.3 * max(0, -c), 0, 0), 'legL-': (-.3 * max(0, c), 0, 0)}
    def lunge(t): e = ease(min(1, t * 1.8)); b = snap(t); return {'_z': .3 * b, 'root': (-.65 * e, 0, 0), 'chest': (-.1 * e, 0, 0), 'head': (.75 * e, 0, 0), 'jaw': (-1. * e, 0, 0), 'armU+': (1.7 * e - .7 * (t > .8), .4 * e, 0), 'armU-': (1.7 * e - .7 * (t > .8), -.4 * e, 0), 'armL+': (.3 * e, 0, 0), 'armL-': (.3 * e, 0, 0), 'legU+': (-.5 * e, .2, 0), 'legU-': (-.4 * e, -.2, 0)}  # flat out through the air, never rearing up
    return r, dict(px=152, units=2.3, anims={'freeze': (4, 2, sit, 8), 'walk': (8, 14, walk, 8, 1.1), 'lunge': (5, 11, lunge, 8)}), {'units': 2.05}  # knee high

CAST.update(phanthom=phanthom, angler=angler, snatcher=snatcher, ghoulcub=ghoulcub, vigil=vigil)

def flenser():  # a bear without its hide: raw muscle, strings of sinew, empty sockets, bitten ears. It kept its fur only on the paws, and the hooks never stopped growing
    meat = mat('fmeat', (.022, .003, .004), (.3, .062, .045), 8, 1., .1); fat = mat('ffat', (.2, .07, .045), (.62, .44, .3), 16, .6, .1); dark = mat('fdark', (.006, .001, .001), (.04, .004, .004), 10, .2); fur = mat('ffur', (.012, .009, .008), (.075, .05, .035), 26, 1.); hook = mat('fhook', (.3, .22, .12), (.82, .72, .5), 9, .3); gum = mat('fgum', (.1, .008, .01), (.32, .03, .035), 14, .3)
    r = Rig(sided({'root': (None, (-.55, 0, .82), (-.2, 0, .88)), 'chest': ('root', (-.15, 0, .88), (.35, 0, .98)), 'neck': ('chest', (.45, 0, 1.), (.7, 0, .98)), 'head': ('neck', (.74, 0, .98), (1.14, 0, .82)), 'jaw': ('head', (.8, 0, .84), (1.1, 0, .72)),
        'armU+': ('chest', (.34, .24, .92), (.28, .33, .48)), 'armL+': ('armU+', (.28, .33, .48), (.42, .32, .14)), 'paw+': ('armL+', (.42, .32, .13), (.6, .32, .05)), 'legU+': ('root', (-.5, .22, .78), (-.32, .28, .42)), 'legL+': ('legU+', (-.32, .28, .42), (-.54, .28, .12)), 'foot+': ('legL+', (-.54, .28, .1), (-.3, .29, .03))}))
    T = [(chain([((-.74, 0, .76), .17), ((-.52, 0, .86), .27), ((-.22, 0, .84), (.28, .27)), ((.08, 0, .88), (.3, .29)), ((.32, 0, 1.0), (.3, .31)), ((.52, 0, 1.0), .22), ((.72, 0, .98), .17)]), ['root', 'chest', 'neck']), (ball((.24, 0, 1.2), .19, (1.4, 1., .7)), ['chest']), (ball((.82, 0, .98), .165, (1.05, .95, .9)), ['head']), (chain([((.86, 0, .95), .12), ((1.02, 0, .875), .085), ((1.15, 0, .84), .062)]), ['head']), (chain([((.82, 0, .84), .075), ((.97, 0, .765), .055), ((1.1, 0, .74), .035)]), ['jaw'])]
    for q, k in SIDES:
        T += [(chain([((.34, q * .22, .98), .18), ((.3, q * .31, .72), .14), ((.28, q * .33, .48), .1), ((.36, q * .33, .3), .1), ((.42, q * .32, .15), .085)]), ['armU' + k, 'armL' + k]), (chain([((-.5, q * .18, .82), .22), ((-.36, q * .27, .52), .15), ((-.36, q * .28, .4), .1), ((-.5, q * .28, .22), .075), ((-.54, q * .28, .1), .075)]), ['legU' + k, 'legL' + k]), (ball((.73, q * .13, 1.12), .055, (.5, 1, .9)), ['head'])]
        T += [(chain([((.4 - .07 * i, q * (.2 + .05 * i), 1.06), .034), ((.34 - .06 * i, q * (.33 + .02 * i), .78), .046), ((.27, q * (.36 + .012 * i), .54), .02)]), ['armU' + k, 'chest'] if i else ['armU' + k]) for i in range(4)] + [(chain([((-.62 + .09 * i, q * .24, .95), .03), ((-.52 + .08 * i, q * .34, .7), .045), ((-.36, q * .34, .46), .02)]), ['legU' + k]) for i in range(4)]
    r.add(T, meat, .015, .014, .035, 2)
    S = [(chain([((-.6 + .1 * i, q * .06, 1.0 + .035 * i), .014), ((-.5 + .12 * i, q * .2, 1.03 + .02 * i), .018), ((-.52 + .13 * i, q * .285, .84 + .012 * i), .01)]), ['root'] if i < 4 else ['chest']) for i in range(7) for q in (1, -1)]
    for q, k in SIDES: S += [(chain([((.31, q * .425, .74), .012), ((.33, q * .42, .5), .018), ((.44, q * .4, .22), .012)]), ['armU' + k, 'armL' + k]), (chain([((-.28, q * .36, .5), .012), ((-.52, q * .35, .24), .016), ((-.6, q * .33, .1), .012)]), ['legL' + k]), (chain([((.72, q * .15, .95), .018), ((.88, q * .125, .86), .02), ((1.0, q * .07, .8), .01)]), ['head']), (chain([((.76, q * .07, 1.12), .02), ((.92, q * .055, 1.01), .018), ((1.08, q * .04, .92), .012)]), ['head'])]
    r.add(S, fat, .008, .008, .03, 2)
    r.add([(ball((.905, q * .095, 1.02), .048, (1.05, .7, .9)), ['head']) for q in (1, -1)] + [(ball((1.19, 0, .865), .036, (.7, 1.25, .8)), ['head'])] + [(ball((.745, q * .165, 1.135), .032, (.5, 1, 1)), ['head']) for q in (1, -1)], dark, 0)
    F = []
    for q, k in SIDES:
        F += [(ball((.45, q * .32, .11), .12, (1.15, 1.05, .8)), ['paw' + k]), (chain([((-.5, q * .28, .06), .085), ((-.29, q * .29, .045), .085)]), ['foot' + k])] + [(chain([((.4 + .09 * cos(a), q * .32 + .1 * sin(a), .16), .03), ((.38 + .13 * cos(a), q * .32 + .14 * sin(a), .29), .004)]), ['armL' + k]) for a in [j * .7 for j in range(9)]] + [(chain([((-.53 + .07 * cos(a), q * .28 + .08 * sin(a), .12), .026), ((-.53 + .11 * cos(a), q * .28 + .12 * sin(a), .24), .004)]), ['legL' + k]) for a in [j * .9 for j in range(7)]]
    r.add(F, fur, .011, .014, .02, 1)
    H = [(chain([((.5, q * (.32 + f * .055), .12), .034), ((.66, q * (.32 + f * .075), .17), .032), ((.84, q * (.32 + f * .09), .13), .022), ((.95, q * (.32 + f * .095), .015), .003)]), ['paw' + k]) for q, k in SIDES for f in (-1.5, -.5, .5, 1.5)] + [(chain([((-.3, q * (.29 + f * .05), .05), .02), ((-.17, q * (.29 + f * .06), .012), .003)]), ['foot' + k]) for q, k in SIDES for f in (-1, 0, 1)]
    H += [(chain([((1.0 + .045 * i, q * (.062 - .012 * i), .835), .015 + .009 * (i == 2)), ((1.01 + .045 * i, q * (.062 - .012 * i), .76 - .05 * (i == 2)), .002)]), ['head']) for i in range(4) for q in (1, -1)] + [(chain([((.96 + .045 * i, q * (.045 - .008 * i), .775), .012), ((.97 + .045 * i, q * (.045 - .008 * i), .83 + .02 * (i == 2)), .002)]), ['jaw']) for i in range(4) for q in (1, -1)]
    r.add(H, hook, 0); r.add([(ball((.98, 0, .785), .042, (2.3, .8, .4)), ['jaw'])], gum, .008, .002)
    def walk(t):
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (.03 * sin(2 * p), .06 * g, .06 * g), 'chest': (.03 * sin(2 * p + 1), .07 * g, -.08 * g), 'neck': (-.12 + .04 * sin(2 * p), 0, .14 * g), 'head': (-.12, .06 * g, .12 * g), 'jaw': (-.18 - .06 * g, 0, 0), 'armU+': (.5 * g, 0, 0), 'armL+': (.45 * max(0, c), 0, 0), 'paw+': (-.45 * max(0, c), 0, 0), 'armU-': (-.5 * g, 0, 0), 'armL-': (.45 * max(0, -c), 0, 0), 'paw-': (-.45 * max(0, -c), 0, 0), 'legU+': (-.45 * g, 0, 0), 'legL+': (-.4 * max(0, -c), 0, 0), 'legU-': (.45 * g, 0, 0), 'legL-': (-.4 * max(0, c), 0, 0)}
    def feel(t): p = t / (4 / 6) * 2 * pi; return {'chest': (.03 * sin(p), 0, 0), 'neck': (-.1 + .06 * sin(p), 0, .4 * sin(p)), 'head': (-.05 + .1 * sin(2 * p), .15 * sin(p), .35 * sin(p)), 'jaw': (-.2 - .1 * sin(p), 0, 0), 'armU+': (.1, 0, 0)}  # turning its face to nothing
    up = lambda e, o=1.: {'root': (.95 * e, 0, 0), 'chest': (.2 * e, 0, 0), 'neck': (-.35 * e, 0, 0), 'head': (-.35 * e, 0, 0), 'jaw': (-.2 - .6 * e, 0, 0), 'armU+': (.7 * e, .95 * e * o, 0), 'armU-': (.7 * e, -.95 * e * o, 0), 'armL+': (.7 * e, 0, 0), 'armL-': (.7 * e, 0, 0), 'paw+': (.2 * e, 0, 0), 'paw-': (.2 * e, 0, 0), 'legU+': (-.75 * e, 0, 0), 'legU-': (-.75 * e, 0, 0), 'legL+': (-.1 * e, 0, 0), 'legL-': (-.1 * e, 0, 0)}
    def rear(t): return up(ease(t))
    def lunge(t):  # both arms sweep in across the front
        e = ease(t); d = up(1 - .45 * e); d.update({'armU+': (.7 + .75 * e, .95 - 1.2 * e, -.5 * e), 'armU-': (.7 + .6 * e, -.95 + 1.2 * e, .5 * e), 'armL+': (.7 - .4 * e, 0, 0), 'armL-': (.7 - .4 * e, 0, 0), 'chest': (.2 - .45 * e, 0, .5 * sin(t * pi)), 'jaw': (-.8, 0, 0)}); return d
    return r, dict(px=224, units=3.15, anims={'freeze': (4, 2, feel, 8), 'walk': (8, 9, walk, 8, 2.1), 'wind': (4, 8, rear, 8), 'lunge': (5, 14, lunge, 8)}), {}

def bat():  # as wide as the tunnel: a pinched face, ears like sails, and Mothrit dust on its mouth
    fur = mat('bfur', (.03, .02, .018), (.2, .125, .09), 26, 1.); skin = mat('bskin', (.05, .022, .022), (.2, .095, .085), 8, .6, .1); bone = mat('bbone', (.08, .04, .035), (.28, .16, .13), 14, .5); pink = mat('bpink', (.2, .07, .06), (.45, .2, .16), 14, .4, .1); fang = mat('bfang', (.55, .5, .36), (.9, .86, .7), 12, .1); eye = mat('beye', (.25, .22, .16), (.5, .46, .36), 10, 0)
    r = Rig(sided({'root': (None, (-.3, 0, 1.05), (.12, 0, 1.2)), 'head': ('root', (.2, 0, 1.24), (.48, 0, 1.2)), 'jaw': ('head', (.3, 0, 1.16), (.46, 0, 1.12)), 'w1+': ('root', (.12, .12, 1.24), (.26, .55, 1.3)), 'w2+': ('w1+', (.26, .55, 1.3), (.1, 1.35, 1.22)), 'leg+': ('root', (-.3, .07, 1.0), (-.48, .1, .84))}))
    P = [(chain([((-.36, 0, 1.0), .09), ((-.18, 0, 1.08), .15), ((.04, 0, 1.18), .185), ((.2, 0, 1.24), .13)]), ['root']), (ball((.3, 0, 1.26), .12, (1.05, 1, .95)), ['head'])] + [(chain([((.0 + .17 * cos(a), .17 * sin(a), 1.24 + .05 * sin(a * 3)), .04), ((-.06 + .24 * cos(a), .23 * sin(a), 1.17), .004)]), ['root']) for a in [i * .45 for i in range(14)]]
    r.add(P, fur, .01, .016, .02, 2)
    F1, F2, F3, F4 = (.38, 1.32, 1.24), (.02, 1.45, 1.2), (-.36, 1.12, 1.16), (-.5, .62, 1.1); m = lambda p, q: (p[0], p[1] * q, p[2])
    Wn = [[(.12, .1, 1.25), (.28, .32, 1.29), (.26, .55, 1.3), (-.12, .6, 1.2), F4, (-.4, .36, 1.1), (-.34, .08, 1.04), (-.1, .08, 1.12)], [(.26, .55, 1.3), (.36, .95, 1.27), F1, (.17, 1.32, 1.23), F2, (-.12, 1.2, 1.19), F3, (-.36, .86, 1.14), F4, (-.12, .58, 1.2)]]
    def web(o, q, n=5):  # a thin sheet with enough points to bend
        c = Vector(np.mean([m(p, q) for p in o], 0)); L = [Vector(m(p, q)) for p in o]; V = [c]; F = []; N = len(L)
        for i in range(1, n + 1): V += [c.lerp(p, i / n) - Vector((0, 0, .03 * sin(i / n * pi))) for p in L]
        for j in range(N): F.append((0, 1 + j, 1 + (j + 1) % N)); F += [(1 + (i - 1) * N + j, 1 + i * N + j, 1 + i * N + (j + 1) % N, 1 + (i - 1) * N + (j + 1) % N) for i in range(1, n)]
        me = bpy.data.meshes.new('w'); me.from_pydata(V, [], F); ob = bpy.data.objects.new('w', me); sc.collection.objects.link(ob); return ob
    r.add([(web(Wn[0], q), ['root', 'w1' + k]) for q, k in SIDES] + [(web(Wn[1], q), ['w1' + k, 'w2' + k]) for q, k in SIDES], skin, 0)
    B = []
    for q, k in SIDES:
        B += [(chain([((.12, q * .12, 1.24), .045), ((.27, q * .34, 1.295), .032), ((.26, q * .55, 1.305), .034)]), ['w1' + k])] + [(chain([((.26, q * .55, 1.305), .026), (((.26 + e[0]) / 2 + .03, q * (.55 + e[1]) / 2, 1.28), .018), (m(e, q), .006)]), ['w2' + k]) for e in (F1, F2, F3)] + [(chain([((.26, q * .55, 1.305), .02), ((-.1, q * .6, 1.21), .014), (m(F4, q), .006)]), ['w1' + k]), (chain([((.27, q * .55, 1.32), .02), ((.4, q * .52, 1.36), .004)]), ['w1' + k]), (chain([((-.3, q * .06, 1.0), .035), ((-.42, q * .09, .9), .02), ((-.46, q * .1, .82), .016)]), ['leg' + k])]
    r.add(B, bone, .009, .004, .03, 2)
    E = [(chain([((.3, q * .07, 1.32), (.03, .055)), ((.26, q * .15, 1.46), (.022, .085)), ((.22, q * .2, 1.62), (.01, .02))]), ['head']) for q in (1, -1)] + [(ball((.4, 0, 1.225), .06, (1.1, 1.05, .8)), ['head']), (chain([((.44, 0, 1.25), .03), ((.47, 0, 1.32), .02), ((.45, 0, 1.38), .005)]), ['head']), (chain([((.32, 0, 1.16), .045), ((.44, 0, 1.13), .028)]), ['jaw'])]
    r.add(E, pink, .009, .005, .03, 2); r.add([(ball((.385, q * .08, 1.285), .016), ['head']) for q in (1, -1)], eye, 0)
    r.add([(chain([((.45, q * .03, 1.2), .012), ((.46, q * .03, 1.115), .002)]), ['head']) for q in (1, -1)] + [(chain([((.43, q * .022, 1.14), .008), ((.435, q * .022, 1.185), .002)]), ['jaw']) for q in (1, -1)] + [(chain([((-.46, q * (.1 + f * .02), .83), .008), ((-.42, q * (.1 + f * .03), .77), .002)]), ['leg' + k]) for q, k in SIDES for f in (-1, 0, 1)], fang, 0)
    def fly(t):
        p = t * 2 * pi; w = .12 + .6 * sin(p); v = .1 + .55 * sin(p - 1.1); return {'_z': -.1 - .1 * cos(p), 'root': (.12 + .06 * sin(p), 0, 0), 'head': (-.1, 0, 0), 'jaw': (-.15, 0, 0), 'w1+': (0, w, 0), 'w1-': (0, -w, 0), 'w2+': (0, v, 0), 'w2-': (0, -v, 0), 'leg+': (-.2 * sin(p), 0, 0), 'leg-': (-.2 * sin(p), 0, 0)}
    def lunge(t): e, b = ease(min(1, t * 1.6)), snap(t); return {'_z': -.1 + .12 * b, 'root': (.5 * e - .7 * b, 0, 0), 'head': (.3 * b, 0, 0), 'jaw': (-.9 * b - .15, 0, 0), 'w1+': (0, .9 * e - .5 * b, -.3 * b), 'w1-': (0, -.9 * e + .5 * b, .3 * b), 'w2+': (0, .5 * e, -.4 * b), 'w2-': (0, -.5 * e, .4 * b), 'leg+': (.9 * b, 0, 0), 'leg-': (.9 * b, 0, 0)}
    return r, dict(px=208, units=3.3, anims={'fly': (8, 13, fly, 8), 'lunge': (5, 12, lunge, 8)}), {'eyes': [.4, .08, 1.285]}

def brightseeker():  # a lacewing that grew a rhino beetle's horn and a mantis's arms. It hangs in the air like a hook, and straightens like a spear
    shell = mat('lshell', (.008, .018, .01), (.1, .15, .045), 7, .35); pale = mat('lpale', (.12, .13, .05), (.36, .37, .17), 14, .4); horn = mat('lhorn', (.05, .022, .008), (.34, .19, .07), 9, .3); blade = mat('lblade', (.35, .3, .14), (.8, .74, .45), 10, .2); eye = mat('leye', (.55, .3, .03), (1., .75, .2), 8, 0); wing = mat('lwing', (.35, .5, .38), (.7, .85, .62), 5, .1); vein = mat('lvein', (.1, .17, .08), (.26, .36, .16), 14, .2)
    wing.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .4
    r = Rig(sided({'root': (None, (-.05, 0, 1.12), (.12, 0, 1.36)), 'ab1': ('root', (-.08, 0, 1.1), (-.38, 0, .95)), 'ab2': ('ab1', (-.38, 0, .95), (-.56, 0, .62)), 'ab3': ('ab2', (-.56, 0, .62), (-.42, 0, .3)), 'head': ('root', (.16, 0, 1.42), (.4, 0, 1.48)), 'armU+': ('root', (.13, .12, 1.3), (.48, .26, 1.3)), 'armL+': ('armU+', (.48, .26, 1.3), (.56, .22, .82)),
        'fore+': ('root', (-.04, .07, 1.26), (-.45, 1.0, 1.42)), 'hind+': ('root', (-.1, .07, 1.2), (-.62, .8, 1.16)), 'legs+': ('root', (-.0, .08, 1.08), (.05, .2, .66)), 'ant+': ('head', (.34, .05, 1.56), (.62, .3, 1.86))}))
    r.add([(chain([((-.06, 0, 1.1), .1), ((.02, 0, 1.22), .175), ((.12, 0, 1.36), .14)]), ['root']), (ball((.24, 0, 1.45), .105, (1.05, 1.05, .9)), ['head'])] + [(ball((-.06, q * .07, 1.24), .12, (1.3, .75, .7)), ['root']) for q in (1, -1)] + [(ball(p, w * 1.12, (1.05, 1.1, 1.05)), [j]) for p, w, j in [((-.18, 0, 1.06), .1, 'ab1'), ((-.3, 0, 1.0), .098, 'ab1'), ((-.41, 0, .9), .093, 'ab2'), ((-.5, 0, .78), .086, 'ab2'), ((-.55, 0, .65), .078, 'ab2'), ((-.555, 0, .53), .068, 'ab3'), ((-.52, 0, .42), .057, 'ab3'), ((-.46, 0, .33), .044, 'ab3')]], shell, .01, .005, .04, 2)
    r.add([(chain([((-.08, 0, 1.04), .075), ((-.36, 0, .9), .07), ((-.49, 0, .62), .058), ((-.4, 0, .27), .02)]), ['ab1', 'ab2', 'ab3'])] + [(chain([((.13, q * .1, 1.31), .05), ((.3, q * .2, 1.36), .058), ((.48, q * .26, 1.31), .036)]), ['armU' + k]) for q, k in SIDES] + [(chain([((.0 - .1 * i, q * .08, 1.1), .02), ((.12 - .16 * i, q * .24, .98), .016), ((.06 - .16 * i, q * .2, .68), .005)]), ['legs' + k]) for q, k in SIDES for i in range(2)], pale, .009, .005, .03, 2)
    r.add([(chain([((.27, 0, 1.48), .1), ((.48, 0, 1.53), .072), ((.66, 0, 1.65), .056), ((.75, 0, 1.86), .042)]), ['head'])] + [(chain([((.74, 0, 1.83), .036), ((.79, q * .1, 2.0), .006)]), ['head']) for q in (1, -1)] + [(chain([((.12, 0, 1.46), .03), ((.2, 0, 1.6), .004)]), ['root'])], horn, .008, .003, .03, 2)
    r.add([(chain([((.48, q * .26, 1.33), .034), ((.66, q * .25, 1.24), (.014, .05)), ((.7, q * .235, 1.02), (.01, .042)), ((.56, q * .21, .78), .003)]), ['armL' + k]) for q, k in SIDES] + [(chain([((.6 - .012 * i * i, q * .245, 1.2 - .1 * i), .009), ((.55 - .012 * i * i, q * .245, 1.17 - .1 * i), .002)]), ['armL' + k]) for q, k in SIDES for i in range(4)], blade, 0)
    r.add([(ball((.3, q * .1, 1.49), .052, (1, .8, 1.05)), ['head']) for q in (1, -1)], eye, 0)
    def leaf(a, b, w, q, n=14):  # a long oval from a to b
        a, b = Vector(a), Vector(b); d = b - a; s = Vector((d.y, -d.x, 0)).normalized() * w; return [tuple((lambda p: (p.x, p.y * q, p.z))(a + d * (.5 - .5 * cos(u)) + s * sin(u) * (.75 + .25 * -cos(u)))) for u in [i / n * 2 * pi for i in range(n)]]
    A, B, C, D = (-.04, .07, 1.27), (-.42, 1.12, 1.46), (-.1, .07, 1.2), (-.7, .86, 1.16)
    r.add([(film(leaf(A, B, .17, q)), ['fore' + k]) for q, k in SIDES] + [(film(leaf(C, D, .15, q)), ['hind' + k]) for q, k in SIDES], wing, 0)
    V = []
    for q, k in SIDES:
        for a, b, w, j in ((A, B, .17, 'fore'), (C, D, .15, 'hind')):
            o = leaf(a, b, w, q); V += [(chain([(p, .008) for p in o[::2] + [o[0]]]), [j + k]), (chain([(o[0], .012), (tuple(np.mean([o[0], o[7]], 0)), .008), (o[7], .003)]), [j + k])] + [(chain([(tuple(np.array(o[0]) + (np.array(o[7]) - np.array(o[0])) * (.15 * i)), .005), (o[i], .004)]), [j + k]) for i in (2, 3, 4, 5)] + [(chain([(tuple(np.array(o[0]) + (np.array(o[7]) - np.array(o[0])) * (.15 * i)), .005), (o[14 - i], .004)]), [j + k]) for i in (2, 3, 4, 5)]
        V.append((chain([((.33, q * .05, 1.55), .009), ((.46, q * .2, 1.76), .007), ((.64, q * .32, 1.82), .003)]), ['ant' + k]))
    r.add(V, vein, 0)
    def beat(p, w=.75): v = w * sin(p); u = w * sin(p - 1.4); return {'fore+': (0, .1 + v, 0), 'fore-': (0, -.1 - v, 0), 'hind+': (0, u, 0), 'hind-': (0, -u, 0)}
    def fly(t): p = t * 2 * pi; return {'_z': -.12 - .05 * cos(p), **beat(p), 'root': (.04 * sin(p), 0, 0), 'ab1': (.05 * sin(p + 1), 0, 0), 'ab2': (.05 * sin(p + 2), 0, 0), 'ab3': (.1 * sin(p + 3), 0, 0), 'legs+': (.08 * sin(p), 0, 0), 'legs-': (.08 * sin(p + 2), 0, 0), 'ant+': (.1 * sin(p), 0, 0), 'ant-': (.1 * sin(p + 1), 0, 0)}
    def rear(t): e = ease(t); return {'_z': -.12 - .1 * e, **beat(t * 5 * pi), 'root': (.4 * e, 0, 0), 'head': (-.45 * e, 0, 0), 'ab1': (.2 * e, 0, 0), 'ab2': (.35 * e, 0, 0), 'ab3': (.5 * e, 0, 0), 'armU+': (.9 * e, .3 * e, 0), 'armU-': (.9 * e, -.3 * e, 0), 'armL+': (.9 * e, 0, 0), 'armL-': (.9 * e, 0, 0)}
    def dart(t): p = t * 2 * pi; return {'_z': -.45, **beat(p, .55), 'root': (-.95, 0, 0), 'head': (.35, 0, 0), 'ab1': (-.0, 0, 0), 'ab2': (-.5, 0, 0), 'ab3': (-.9, 0, 0), 'armU+': (1.1, .35, 0), 'armU-': (1.1, -.35, 0), 'armL+': (.9, 0, 0), 'armL-': (.9, 0, 0), 'legs+': (-.9, 0, 0), 'legs-': (-.9, 0, 0)}
    def lunge(t): e, b = ease(min(1, t * 1.6)), snap(t); return {'_z': -.15, **beat(t * 4 * pi), 'root': (.35 * e - .7 * b, 0, 0), 'head': (.2 * b, 0, 0), 'armU+': (.9 * e - 1.1 * b, .2, 0), 'armU-': (.9 * e - 1.1 * b, -.2, 0), 'armL+': (.8 * e - 1.2 * b, 0, 0), 'armL-': (.8 * e - 1.2 * b, 0, 0)}
    return r, dict(px=192, units=3., anims={'fly': (6, 26, fly, 8), 'wind': (4, 8, rear, 8), 'charge': (2, 24, dart, 8), 'lunge': (4, 12, lunge, 8)}), {'eyes': [.32, .1, 1.49]}

CAST.update(flenser=flenser, bat=bat, brightseeker=brightseeker)

def minotaur():  # a pit bull of a miner: the Warden's shoulders on hooves, a shag of black hair, and a pit lantern lashed between the horns so that nobody has seen its face
    hide = mat('mhide', (.03, .017, .011), (.17, .1, .068), 10, .8); shag = mat('mshag', (.006, .005, .005), (.045, .034, .028), 28, 1.); horn = mat('mhorn', (.1, .075, .045), (.58, .49, .34), 11, .5); hoof = mat('mhoof', (.012, .01, .009), (.09, .075, .06), 13, .3); iron = mat('miron', (.035, .034, .036), (.17, .155, .15), 15, .4)
    rope = mat('mrope', (.17, .12, .06), (.45, .35, .2), 34, .7); glass = mat('mglass', (.95, .75, .4), (1., .92, .65), 6, 0, 0, (.9, .68, .32)); wet = mat('mwet', (.05, .02, .018), (.2, .085, .07), 13, .3)
    r = Rig(sided({'root': (None, (-.3, 0, .98), (-.14, 0, 1.12)), 'spine': ('root', (-.14, 0, 1.14), (.08, 0, 1.46)), 'chest': ('spine', (.08, 0, 1.46), (.32, 0, 1.68)), 'neck': ('chest', (.36, 0, 1.64), (.56, 0, 1.58)), 'head': ('neck', (.58, 0, 1.58), (.94, 0, 1.32)), 'jaw': ('head', (.66, 0, 1.42), (.94, 0, 1.24)), 'lamp': ('head', (.84, 0, 1.74), (.86, 0, 1.46)),
        'armU+': ('chest', (.24, .4, 1.62), (.26, .62, 1.14)), 'armL+': ('armU+', (.26, .62, 1.14), (.5, .58, .72)), 'hand+': ('armL+', (.5, .58, .7), (.62, .55, .48)),
        'legU+': ('root', (-.3, .2, .98), (-.04, .28, .62)), 'legL+': ('legU+', (-.04, .28, .62), (-.34, .29, .3)), 'foot+': ('legL+', (-.34, .29, .28), (-.2, .3, .03))}))
    P = [(chain([((-.36, 0, .98), .2), ((-.2, 0, 1.14), (.21, .24)), ((-.02, 0, 1.36), (.26, .31)), ((.18, 0, 1.56), (.29, .4)), ((.36, 0, 1.62), (.23, .3)), ((.54, 0, 1.58), .17)]), ['root', 'spine', 'chest', 'neck']), (ball((.64, 0, 1.56), .165, (1.1, 1., 1.)), ['head']), (chain([((.68, 0, 1.52), .14), ((.84, 0, 1.4), .105), ((.98, 0, 1.31), (.095, .11))]), ['head']), (chain([((.7, 0, 1.4), .07), ((.86, 0, 1.28), .06), ((.95, 0, 1.23), .045)]), ['jaw'])]
    for q, k in SIDES:
        P += [(chain([((.18, q * .32, 1.64), .22), ((.23, q * .52, 1.44), .17), ((.26, q * .62, 1.16), .125), ((.38, q * .62, .94), .14), ((.5, q * .58, .73), .095)]), ['armU' + k, 'armL' + k]), (chain([((-.3, q * .15, 1.0), .2), ((-.1, q * .26, .7), .16), ((-.12, q * .28, .56), .115), ((-.32, q * .29, .32), .07), ((-.22, q * .3, .1), .062)]), ['legU' + k, 'legL' + k, 'foot' + k]), (ball((.54, q * .57, .62), .11, (1., .9, 1.1)), ['hand' + k]), (chain([((.6, q * .16, 1.62), .06), ((.54, q * .3, 1.6), .045), ((.5, q * .37, 1.55), .012)]), ['head'])]
        for f in range(4): P.append((chain([((.55, q * (.5 + f * .045), .6), .045), ((.65, q * (.48 + f * .05), .5), .04), ((.62, q * (.48 + f * .05), .38), .028)]), ['hand' + k]))
    r.add(P, hide, .016, .015, .045, 3)
    F = [(chain([((-.2 + .13 * i, 0, 1.32 + .145 * i - .012 * i * i), .15 + .02 * min(i, 3)), ((-.36 + .1 * i, 0, 1.24 + .12 * i), .02)]), ['spine', 'chest'] if i < 4 else ['chest', 'neck']) for i in range(6)]
    for q, k in SIDES: F += [(chain([((.3 - .12 * i, q * (.2 + .06 * i), 1.76 - .05 * i), .1), ((.2 - .14 * i, q * (.32 + .07 * i), 1.62 - .07 * i), .075), ((.12 - .14 * i, q * (.38 + .06 * i), 1.42 - .06 * i), .01)]), ['chest']) for i in range(4)] + [(chain([((.6 - .05 * i, q * .1, 1.44), .09), ((.55 - .07 * i, q * .11, 1.26 - .03 * i), .05), ((.52 - .07 * i, q * .1, 1.1 - .03 * i), .008)]), ['neck']) for i in range(2)] + [(chain([((-.3 + .06 * cos(a), q * .29 + .07 * sin(a), .3), .042), ((-.24 + .1 * cos(a), q * .3 + .1 * sin(a), .1), .006)]), ['foot' + k]) for a in [j * .9 for j in range(7)]] + [(ball((-.16, q * .2, .9), .18, (1.1, .75, 1.15)), ['legU' + k, 'root'])]
    F += [(chain([((-.46, 0, .98), .035), ((-.62, 0, .78), .024), ((-.62, 0, .5), .02)]), ['root']), (ball((-.62, 0, .42), .055, (.9, .9, 1.7)), ['root'])]
    r.add(F, shag, .014, .017, .024, 1)
    H = [(chain([((.6, q * .11, 1.68), .085), ((.62, q * .3, 1.76), .078), ((.68, q * .5, 1.8), .062), ((.8, q * .62, 1.88), .042), ((.96, q * .64, 2.02), .005)]), ['head']) for q in (1, -1)]
    r.add(H, horn, .01, .008, .05, 2); r.add([(chain([((-.22, q * .3, .11), .075), ((-.15, q * .3, .025), .09)]), ['foot' + k]) for q, k in SIDES], hoof, .01)
    r.add([(ball((1.04, 0, 1.33), .055, (.7, 1.5, .9)), ['head'])], wet, .006)
    r.add([(ball((.88, 0, 1.6), .105, (.95, .95, 1.25)), ['lamp'])], glass, 0)
    I = [(chain([((.88, 0, 1.74), .125), ((.88, 0, 1.79), .085), ((.88, 0, 1.84), .03)]), ['lamp']), (chain([((.88, 0, 1.45), .12), ((.88, 0, 1.42), .1)]), ['lamp'])] + [(chain([((.88 + .13 * cos(a), .13 * sin(a), 1.74), .021), ((.88 + .145 * cos(a), .145 * sin(a), 1.6), .021), ((.88 + .125 * cos(a), .125 * sin(a), 1.45), .021)]), ['lamp']) for a in [j * pi / 2 + pi / 4 for j in range(4)]]
    I += [(chain([((.66 + .02 * cos(a), q * (.38 + .0 * a) , 1.77), .092), ((.665, q * .42, 1.785), .088)]), ['head']) for q in (1, -1) for a in (0,)] + [(chain([((.4, q * .56, .8), .118), ((.45, q * .585, .77), .118)]), ['armL' + k]) for q, k in SIDES]
    r.add(I, iron, .006, .003, .03, 1)
    R = [(chain([((.67, q * .4, 1.86), .02), ((.8, q * .16, 1.85), .02), ((.88, 0, 1.86), .024)]), ['head']) for q in (1, -1)] + [(chain([((.64, q * .22, 1.66), .02), ((.8, q * .15, 1.52), .018), ((.88, q * .1, 1.44), .018)]), ['head']) for q in (1, -1)] + [(chain([((.36, q * .1, 1.88), .03), ((.44, q * .34, 1.66), .032), ((.36, q * .3, 1.4), .03), ((.2, 0, 1.24), .03)]), ['chest']) for q in (1, -1)] + [(chain([((.635 + .03 * j, q * (.32 + .05 * j), 1.68 + .012 * j), .02), ((.6 + .03 * j, q * (.32 + .05 * j), 1.85 + .01 * j), .02)]), ['head']) for q in (1, -1) for j in range(3)]
    r.add(R, rope, .006, .006, .03, 1)
    def walk(t):  # heavy, nose down, following the ground
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (-.06 + .04 * sin(2 * p), .06 * g, .1 * g), 'spine': (-.1 - .03 * sin(2 * p), 0, -.1 * g), 'chest': (-.06 + .03 * sin(2 * p + 1), .06 * g, -.1 * g), 'neck': (-.08, 0, .1 * g), 'head': (-.1 - .05 * sin(2 * p + 1), 0, .1 * sin(p + .6)), 'jaw': (-.1, 0, 0), 'lamp': (.12 * sin(2 * p), .14 * g, 0),
            'armU+': (.42 * g, .08, 0), 'armL+': (.25 + .2 * max(0, g), 0, 0), 'armU-': (-.42 * g, -.08, 0), 'armL-': (.25 + .2 * max(0, -g), 0, 0), 'legU+': (-.5 * g, 0, 0), 'legL+': (-.55 * max(0, -c), 0, 0), 'foot+': (.3 * max(0, -c), 0, 0), 'legU-': (.5 * g, 0, 0), 'legL-': (-.55 * max(0, c), 0, 0), 'foot-': (.3 * max(0, c), 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'chest': (.04 * sin(p), 0, 0), 'neck': (-.1 + .06 * sin(p), 0, .18 * sin(p)), 'head': (-.08 + .05 * sin(2 * p), .06 * sin(p), .2 * sin(p)), 'jaw': (-.1 - .08 * sin(p), 0, 0), 'lamp': (0, .16 * sin(p + 1), 0), 'armL+': (.2, 0, 0), 'armL-': (.2, 0, 0)}
    low = lambda e: {'root': (-.3 * e, 0, 0), 'spine': (-.28 * e, 0, 0), 'chest': (-.2 * e, 0, 0), 'neck': (.12 * e, 0, 0), 'head': (.05 * e, 0, 0), 'lamp': (.4 * e, 0, 0)}  # head down, horns first
    def rear(t): e = ease(t); return {**low(e), 'jaw': (-.35 * e, 0, 0), 'armU+': (-.5 * e, .25 * e, 0), 'armU-': (-.5 * e, -.25 * e, 0), 'armL+': (.7 * e, 0, 0), 'armL-': (.7 * e, 0, 0), 'legU+': (-.35 * e, 0, 0), 'legL+': (-.5 * e, 0, 0), 'legU-': (.4 * e, 0, 0)}  # one hoof scrapes
    def charge(t):
        p = t * 2 * pi; g, c = sin(p), cos(p); d = low(1); d.update({'_z': .05 * abs(c), 'jaw': (-.3, 0, 0), 'armU+': (-.55 + .5 * g, .2, 0), 'armU-': (-.55 - .5 * g, -.2, 0), 'armL+': (.8, 0, 0), 'armL-': (.8, 0, 0), 'legU+': (.25 - .85 * g, 0, 0), 'legL+': (-.8 * max(0, -c), 0, 0), 'legU-': (.25 + .85 * g, 0, 0), 'legL-': (-.8 * max(0, c), 0, 0)}); return d
    def lunge(t):  # horns down, then thrown up
        w = ease(min(1, t * 2.5)) * (1 - ease(max(0, t * 2.2 - .9))); u = ease(max(0, t * 2.2 - .9)); d = low(w); d.update({'chest': (-.2 * w + .28 * u, 0, .25 * u), 'neck': (.12 * w + .3 * u, 0, 0), 'head': (.45 * u, .2 * u, 0), 'jaw': (-.6 * u, 0, 0), 'armU+': (.5 * u - .3 * w, .4 * u, 0), 'armU-': (.5 * u - .3 * w, -.4 * u, 0), 'armL+': (.5, 0, 0), 'armL-': (.5, 0, 0)}); return d
    return r, dict(px=224, units=3.2, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 9, walk, 8, 2.2), 'wind': (4, 8, rear, 8), 'charge': (6, 12, charge, 8), 'lunge': (5, 12, lunge, 8)}), {}

CAST.update(minotaur=minotaur)

def jabberwocky():  # the Lair's own: a wyvern on a neck too long for it, on two legs, with a bug's four glass wings, goggling eyes and a rodent's two front teeth
    hide = mat('jhide', (.02, .028, .018), (.14, .19, .11), 12, .8, .05); belly = mat('jbelly', (.14, .12, .06), (.42, .37, .2), 18, .6, .1); horn = mat('jhorn', (.06, .045, .03), (.42, .34, .23), 11, .4); wing = mat('jwing', (.07, .09, .1), (.34, .42, .42), 7, .15); vein = mat('jvein', (.012, .012, .01), (.07, .065, .05), 20, .2); eye = mat('jeye', (.9, .7, .15), (1., .85, .3), 6, 0, 0, (1., .66, .12)); tooth = mat('jtooth', (.62, .58, .42), (.86, .82, .66), 9, .1); gum = mat('jgum', (.14, .02, .02), (.34, .07, .06), 13, .2)
    r = Rig(sided({'root': (None, (-.2, 0, .9), (.06, 0, 1.0)), 'chest': ('root', (.06, 0, 1.0), (.34, 0, 1.14)), 'n1': ('chest', (.36, 0, 1.16), (.52, 0, 1.46)), 'n2': ('n1', (.52, 0, 1.46), (.54, 0, 1.8)), 'n3': ('n2', (.54, 0, 1.8), (.7, 0, 2.08)), 'head': ('n3', (.7, 0, 2.08), (1.02, 0, 2.0)), 'jaw': ('head', (.76, 0, 2.02), (1.0, 0, 1.9)),
        'legU+': ('root', (-.16, .19, .9), (.1, .27, .56)), 'legL+': ('legU+', (.1, .27, .56), (-.2, .29, .26)), 'foot+': ('legL+', (-.2, .29, .25), (.02, .3, .03)),
        'armU+': ('chest', (.3, .17, 1.05), (.46, .28, .84)), 'armL+': ('armU+', (.46, .28, .84), (.66, .24, .82)),
        't1': ('root', (-.3, 0, .9), (-.66, 0, .72)), 't2': ('t1', (-.66, 0, .72), (-1.04, 0, .5)), 't3': ('t2', (-1.04, 0, .5), (-1.46, 0, .4)),
        'fore+': ('chest', (.14, .1, 1.3), (-.3, 1.2, 1.9)), 'hind+': ('chest', (-.02, .1, 1.2), (-.72, .96, 1.34))}))
    P = [(chain([((-.36, 0, .86), .15), ((-.18, 0, .93), .23), ((.06, 0, 1.02), .25), ((.28, 0, 1.12), .2), ((.4, 0, 1.24), .12)]), ['root', 'chest']),
         (chain([((.34, 0, 1.18), .13), ((.52, 0, 1.46), .085), ((.54, 0, 1.8), .072), ((.7, 0, 2.08), .075)]), ['n1', 'n2', 'n3']),
         (ball((.78, 0, 2.09), .12, (1.15, 1., .9)), ['head']), (chain([((.82, 0, 2.06), .09), ((.96, 0, 2.02), .065), ((1.08, 0, 1.99), .055)]), ['head']), (chain([((.78, 0, 1.98), .05), ((.92, 0, 1.91), .04), ((1.04, 0, 1.89), .025)]), ['jaw']),
         (chain([((-.3, 0, .9), .15), ((-.66, 0, .72), .09), ((-1.04, 0, .5), .055), ((-1.46, 0, .4), .014)]), ['t1', 't2', 't3'])]
    for q, k in SIDES:
        P += [(chain([((-.18, q * .16, .9), .17), ((.06, q * .27, .62), .11), ((.08, q * .28, .54), .08), ((-.2, q * .29, .27), .045), ((-.1, q * .3, .08), .042)]), ['legU' + k, 'legL' + k, 'foot' + k]),
              (chain([((.3, q * .17, 1.07), .065), ((.46, q * .28, .84), .042), ((.66, q * .24, .82), .03)]), ['armU' + k, 'armL' + k])]
        for f in (-1, 0, 1): P.append((chain([((-.1, q * .3, .07), .038), ((.06, q * (.3 + f * .09), .035), .026), ((.14, q * (.3 + f * .12), .02), .008)]), ['foot' + k]))
    r.add(P, hide, .015, .012, .045, 3)
    r.add([(chain([((-.28, 0, .78), .1), ((.04, 0, .86), .17), ((.3, 0, 1.0), .13)]), ['root', 'chest']), (chain([((.42, 0, 1.2), .07), ((.6, 0, 1.46), .05), ((.6, 0, 1.78), .045), ((.73, 0, 2.0), .045)]), ['n1', 'n2', 'n3'])], belly, .012, .01, .03, 2)
    r.add([(chain([((x, 0, z), .028), ((x - .09, 0, z + h), .003)]), [j]) for x, z, h, j in ((-.28, 1.05, .14, 'root'), (-.08, 1.22, .13, 'root'), (.44, 1.52, .07, 'n1'), (.46, 1.72, .07, 'n2'), (.52, 1.94, .08, 'n3'), (-.5, .9, .12, 't1'), (-.76, .73, .1, 't1'), (-1.02, .57, .08, 't2'))] + [(chain([((.74, q * .07, 2.16), .032), ((.56, q * .17, 2.3), .019), ((.42, q * .19, 2.32), .003)]), ['head']) for q in (1, -1)] + [(chain([((1.02, q * .05, 2.02), .012), ((1.12, q * .24, 1.9), .007), ((1.08, q * .34, 1.72), .002)]), ['head']) for q in (1, -1)], horn, .008, .004, .03, 2)
    r.add([(chain([((.66 + .012 * i, q * .25, .83 - .0 * i), .008), ((.76, q * (.2 + .045 * i), .78), .002)]), ['armL' + k]) for q, k in SIDES for i in range(3)] + [(chain([((.14, q * (.3 + f * .12), .022), .008), ((.21, q * (.3 + f * .13), .002), .002)]), ['foot' + k]) for q, k in SIDES for f in (-1, 0, 1)], horn, 0)
    r.add([(chain([((1.07, q * .025, 1.98), .022), ((1.09, q * .025, 1.86), .016)]), ['head']) for q in (1, -1)] + [(chain([((x, q * .045, 1.99 - .15 * (x - .86)), .009), ((x + .005, q * .048, 1.94 - .15 * (x - .86)), .002)]), ['head']) for x in (.88, .93, .98, 1.03) for q in (1, -1)] + [(chain([((x, q * .03, 1.92 - .1 * (x - .86)), .008), ((x, q * .032, 1.96 - .1 * (x - .86)), .002)]), ['jaw']) for x in (.88, .95) for q in (1, -1)], tooth, 0)
    r.add([(ball((.92, 0, 1.955), .045, (1.8, .8, .35)), ['jaw'])], gum, .008, .002)
    r.add([(ball((.84, q * .1, 2.13), .048), ['head']) for q in (1, -1)], eye, 0)
    def leaf(a, b, w, q, n=14):  # a long oval from a to b, its far end narrowing
        a, b = Vector(a), Vector(b); d = b - a; s = d.cross(Vector((0, 0, 1))).normalized() * w; return [tuple((lambda p: (p.x, p.y * q, p.z))(a + d * (.5 - .5 * cos(u)) + s * sin(u) * (.75 + .25 * -cos(u)) + Vector((0, 0, .1 * sin(u * .5) ** 2)))) for u in [i / n * 2 * pi for i in range(n)]]
    A, B, C, D = (.14, .1, 1.3), (-.34, 1.3, 1.94), (-.02, .1, 1.2), (-.76, 1.02, 1.34)
    r.add([(film(leaf(A, B, .25, q)), ['fore' + k]) for q, k in SIDES] + [(film(leaf(C, D, .2, q)), ['hind' + k]) for q, k in SIDES], wing, 0)
    V = []
    for q, k in SIDES:
        for a, b, w, j in ((A, B, .25, 'fore'), (C, D, .2, 'hind')):
            o = leaf(a, b, w, q); at = lambda i: tuple(np.array(o[0]) + (np.array(o[7]) - np.array(o[0])) * (.15 * i))
            V += [(chain([(p, .011) for p in o + [o[0]]]), [j + k]), (chain([(o[0], .026), (at(3.3), .016), (o[7], .006)]), [j + k])] + [(chain([(at(i), .009), (o[m], .006)]), [j + k]) for i in (2, 3, 4, 5) for m in (i, 14 - i)]
    r.add(V, vein, 0)
    def beat(p, w): v = w * sin(p); u = w * sin(p - 1.3); return {'fore+': (0, .08 + v, 0), 'fore-': (0, -.08 - v, 0), 'hind+': (0, u, 0), 'hind-': (0, -u, 0)}
    def walk(t):  # a high, picking step, the head held level while the neck works under it
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'_z': .02 * abs(c), **beat(2 * p, .06), 'root': (-.04 + .04 * sin(2 * p), .05 * g, .08 * g), 'n1': (-.1 * sin(2 * p), 0, -.08 * g), 'n2': (.16 * sin(2 * p), 0, -.04 * g), 'n3': (-.06 * sin(2 * p), 0, .04 * g), 'head': (-.04, 0, .1 * g), 'jaw': (-.12, 0, 0),
            'legU+': (-.55 * g, 0, 0), 'legL+': (-.7 * max(0, -c), 0, 0), 'foot+': (.45 * max(0, -c), 0, 0), 'legU-': (.55 * g, 0, 0), 'legL-': (-.7 * max(0, c), 0, 0), 'foot-': (.45 * max(0, c), 0, 0), 'armU+': (.2 * g, 0, 0), 'armU-': (-.2 * g, 0, 0), 't1': (0, 0, .14 * g), 't2': (.05 * sin(2 * p), 0, .18 * sin(p - 1)), 't3': (0, 0, .25 * sin(p - 2))}
    def idle(t):  # listening: the neck goes up and the head turns, slowly, one side then the other
        p = t / (4 / 6) * 2 * pi; return {**beat(p, .05), 'n1': (-.06, 0, .22 * sin(p)), 'n2': (.05, 0, .2 * sin(p)), 'n3': (.06 * sin(2 * p), 0, .24 * sin(p)), 'head': (-.1, .2 * sin(p), .3 * sin(p)), 'jaw': (-.1 - .06 * sin(2 * p), 0, 0), 't2': (0, 0, .2 * sin(p)), 't3': (0, 0, .3 * sin(p - 1))}
    def rear(t): e = ease(t); return {'_z': .06 * e, **beat(t * 4 * pi, .45), 'root': (.28 * e, 0, 0), 'n1': (.42 * e, 0, 0), 'n2': (.2 * e, 0, 0), 'n3': (-.4 * e, 0, 0), 'head': (-.35 * e, 0, 0), 'jaw': (-.55 * e, 0, 0), 'armU+': (.7 * e, .3 * e, 0), 'armU-': (.7 * e, -.3 * e, 0), 'legU+': (-.25 * e, 0, 0), 'legU-': (-.25 * e, 0, 0), 't1': (-.3 * e, 0, 0), 't2': (-.3 * e, 0, 0)}
    def charge(t):
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'_z': -.05 + .06 * abs(c), **beat(p * 2, .4), 'root': (-.18, 0, .05 * g), 'n1': (-.62, 0, 0), 'n2': (-.35, 0, 0), 'n3': (.5, 0, 0), 'head': (.4, 0, 0), 'jaw': (-.5, 0, 0), 'armU+': (-.5, .2, 0), 'armU-': (-.5, -.2, 0), 'legU+': (.2 - .9 * g, 0, 0), 'legL+': (-.9 * max(0, -c), 0, 0), 'legU-': (.2 + .9 * g, 0, 0), 'legL-': (-.9 * max(0, c), 0, 0), 't1': (.2, 0, .1 * g), 't2': (.15, 0, .1 * g)}
    def lunge(t):  # the neck draws back, then the whole length of it goes out
        w = ease(min(1, t * 2.5)) * (1 - ease(max(0, t * 2.2 - .9))); u = ease(max(0, t * 2.2 - .9)); return {**beat(t * 4 * pi, .3), 'root': (.2 * w - .2 * u, 0, 0), 'n1': (.45 * w - .8 * u, 0, 0), 'n2': (.3 * w - .5 * u, 0, 0), 'n3': (-.45 * w + .55 * u, 0, 0), 'head': (-.3 * w + .5 * u, 0, 0), 'jaw': (-.8 * w - .1, 0, 0), 'armU+': (.8 * w, .3, 0), 'armU-': (.8 * w, -.3, 0)}
    return r, dict(px=240, units=3.8, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 9, walk, 8, 2.2), 'wind': (4, 8, rear, 8), 'charge': (6, 12, charge, 8), 'lunge': (5, 12, lunge, 8)}), {'eyes': [.86, .11, 2.13]}

CAST.update(jabberwocky=jabberwocky)

def razorback():  # a boar-sized quill rat: a low, humped body under a cloak of needles, and a head that is only skin, folded shut where a face would be
    hide = mat('rhide', (.05, .036, .03), (.25, .175, .135), 13, .8, .05); fold = mat('rfold', (.2, .1, .08), (.56, .37, .3), 20, .7, .1); quill = mat('rquill', (.09, .065, .045), (.8, .72, .55), 5, .2); tip = mat('rtip', (.02, .012, .01), (.1, .06, .045), 9, .1); slit = mat('rslit', (.02, .003, .003), (.11, .015, .013), 12, .2)
    r = Rig(sided({'root': (None, (-.25, 0, .5), (.05, 0, .55)), 'chest': ('root', (.05, 0, .55), (.36, 0, .5)), 'neck': ('chest', (.38, 0, .5), (.54, 0, .44)), 'head': ('neck', (.55, 0, .43), (.86, 0, .32)),
        'fU+': ('chest', (.3, .17, .44), (.26, .21, .22)), 'fL+': ('fU+', (.26, .21, .22), (.32, .21, .03)), 'bU+': ('root', (-.32, .17, .46), (-.2, .23, .26)), 'bL+': ('bU+', (-.2, .23, .26), (-.42, .23, .12)), 'bF+': ('bL+', (-.42, .23, .11), (-.28, .24, .02)),
        'q1': ('chest', (.25, 0, .6), (.05, 0, .8)), 'q2': ('root', (.02, 0, .66), (-.2, 0, .86)), 'q3': ('root', (-.25, 0, .64), (-.5, 0, .8))}))
    P = [(chain([((-.52, 0, .42), .17), ((-.32, 0, .5), (.25, .25)), ((-.06, 0, .55), (.28, .28)), ((.2, 0, .53), (.26, .25)), ((.42, 0, .47), .19), ((.56, 0, .43), .15)]), ['root', 'chest', 'neck'])]
    for q, k in SIDES:
        P += [(chain([((.28, q * .14, .46), .13), ((.26, q * .2, .3), .09), ((.27, q * .21, .2), .06), ((.32, q * .21, .06), .055)]), ['fU' + k, 'fL' + k]), (chain([((-.32, q * .15, .46), .17), ((-.22, q * .22, .28), .1), ((-.32, q * .23, .18), .06), ((-.42, q * .23, .1), .05), ((-.3, q * .24, .03), .055)]), ['bU' + k, 'bL' + k, 'bF' + k])]
    r.add(P, hide, .015, .014, .035, 2)
    r.add([(chain([((.54, 0, .44), .16), ((.68, 0, .41), .155), ((.8, 0, .365), .125), ((.88, 0, .335), .095), ((.93, 0, .315), .06)]), ['head'])] + [(chain([((.6 + .075 * i, q * .02, .59 - .035 * i), .028), ((.62 + .075 * i, q * .13, .49 - .035 * i), .03), ((.65 + .06 * i, q * .1, .33 - .01 * i), .015)]), ['head']) for i in range(4) for q in (1, -1)], fold, .012, .01, .03, 2)
    r.add([(chain([((.9, 0, .425), .012), ((.985, 0, .335), .017), ((.935, 0, .25), .012)]), ['head'])], slit, .003)  # shut like a purse
    Q = []; E = []
    for row in range(9):
        x = .3 - row * .095; bone = 'q1' if row < 3 else 'q2' if row < 6 else 'q3'; n = 9 if row % 2 else 8
        for j in range(n):
            a = (j - (n - 1) / 2) * .33; long = (.44 + .07 * sin(row * 2.1 + j * 1.7)) * (1 - .1 * abs(a)); y, z = .25 * sin(a), .53 + .25 * cos(a); dx, dy, dz = -.8, .55 * sin(a), .42 * cos(a) + .1; s = long / (dx * dx + dy * dy + dz * dz) ** .5
            b = (x + dx * s, y + dy * s, z + dz * s); m = tuple(p + (e - p) * .68 for p, e in zip((x, y, z), b)); Q.append((chain([((x, y * .9, z - .03), .017), (m, .015)]), [bone])); E.append((chain([(m, .0155), (b, .002)]), [bone]))
    r.add(Q, quill, 0); r.add(E, tip, 0)
    r.add([(chain([((.33, q * (.21 + .03 * i), .045), .018), ((.4, q * (.21 + .045 * i), .04), .016), ((.46, q * (.21 + .055 * i), .006), .003)]), ['fL' + k]) for q, k in SIDES for i in (-1, 0, 1)], tip, 0)
    up = lambda e: {'q1': (-.75 * e, 0, 0), 'q2': (-.7 * e, 0, 0), 'q3': (-.55 * e, 0, 0)}
    def walk(t):  # a waddle, with the quills rattling
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (.02 * sin(2 * p), .07 * g, .07 * g), 'chest': (.02, .03 * g, -.09 * g), 'neck': (-.05, 0, .06 * g), 'head': (.05 * sin(2 * p), 0, .1 * g), 'q1': (.05 * sin(2 * p), 0, .04 * g), 'q2': (.06 * sin(2 * p + 1), 0, .05 * g), 'q3': (.07 * sin(2 * p + 2), 0, .06 * g),
            'fU+': (.5 * g, 0, 0), 'fL+': (-.5 * max(0, c), 0, 0), 'fU-': (-.5 * g, 0, 0), 'fL-': (-.5 * max(0, -c), 0, 0), 'bU+': (-.45 * g, 0, 0), 'bL+': (.35 * max(0, -c), 0, 0), 'bU-': (.45 * g, 0, 0), 'bL-': (.35 * max(0, c), 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'neck': (-.05 + .05 * sin(p), 0, .22 * sin(p)), 'head': (-.05 + .1 * sin(2 * p), .1 * sin(p), .3 * sin(p)), 'chest': (.02 * sin(p), 0, 0), 'q1': (.05 * sin(2 * p), 0, 0), 'q3': (.06 * sin(2 * p + 1), 0, 0)}
    def rear(t): e = ease(t); return {**up(e), 'root': (-.1 * e, 0, 0), 'chest': (-.12 * e, 0, 0), 'neck': (-.2 * e, 0, 0), 'head': (-.35 * e, 0, 0), 'fU+': (.3 * e, .1 * e, 0), 'fU-': (.3 * e, -.1 * e, 0)}  # head down between its feet, everything else up
    def lunge(t): b = snap(t); d = rear(1 - .75 * ease(max(0, t * 1.6 - .5))); d.update({'chest': (-.12 - .2 * b, 0, 0), '_z': .05 * b}); return d
    return r, dict(px=176, units=2.3, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 10, walk, 8, 1.7), 'wind': (4, 8, rear, 8), 'lunge': (5, 14, lunge, 8)}), {}

CAST.update(razorback=razorback)

def mongilesis():  # a Bloodgill that got up and ran: a raptor's legs under a fish, gills like a ruff that never quite close, a stiff tail
    skin = mat('mskin', (.02, .07, .065), (.2, .4, .34), 13, .5, .1); belly = mat('mbelly', (.38, .42, .36), (.66, .7, .6), 12, .3); fin = mat('mfin', (.09, .02, .02), (.34, .12, .1), 14, .5); tooth = mat('mtooth', (.6, .58, .48), (.88, .85, .72), 12, .1); gill = mat('mgill', (.3, .01, .02), (.74, .08, .08), 20, .4); eye = mat('meye', (.75, .6, .2), (.95, .82, .35), 5, .1)
    T = [(-.22, .74), (-.5, .78), (-.78, .82), (-1.06, .84), (-1.3, .86)]; J = {'root': (None, (-.12, 0, .72), (.08, 0, .76)), 'chest': ('root', (.08, 0, .76), (.3, 0, .84)), 'neck': ('chest', (.3, 0, .86), (.46, 0, 1.08)), 'head': ('neck', (.46, 0, 1.1), (.8, 0, 1.08)), 'jaw': ('head', (.52, 0, 1.03), (.78, 0, .98)),
        'armU+': ('chest', (.26, .12, .78), (.3, .2, .62)), 'armL+': ('armU+', (.3, .2, .62), (.48, .16, .55)), 'legU+': ('root', (-.1, .12, .7), (.1, .17, .44)), 'legL+': ('legU+', (.1, .17, .44), (-.16, .17, .22)), 'foot+': ('legL+', (-.16, .17, .22), (.02, .17, .03))}
    for i in range(4): J[f't{i}'] = ('root' if i == 0 else f't{i-1}', (T[i][0], 0, T[i][1]), (T[i + 1][0], 0, T[i + 1][1]))
    r = Rig(sided(J)); P = [(chain([((.46, 0, 1.08), .085), ((.36, 0, .94), .1), ((.22, 0, .82), .15), ((.02, 0, .75), .165), ((-.18, 0, .74), .14), ((-.42, 0, .77), .085), ((-.78, 0, .82), .05), ((-1.06, 0, .84), .03), ((-1.3, 0, .86), .012)]), ['neck', 'chest', 'root', 't0', 't1', 't2', 't3']), (chain([((.44, 0, 1.12), .095), ((.58, 0, 1.13), (.07, .085)), ((.72, 0, 1.09), (.045, .055)), ((.82, 0, 1.06), (.026, .04))]), ['head']), (chain([((.48, 0, 1.03), .06), ((.64, 0, 1.0), (.035, .06)), ((.79, 0, .995), (.02, .034))]), ['jaw'])]
    for q, k in SIDES:
        P += [(chain([((-.08, q * .1, .72), .14), ((.04, q * .16, .55), .09), ((.1, q * .17, .43), .055), ((-.04, q * .17, .32), .042), ((-.16, q * .17, .21), .034), ((-.06, q * .17, .09), .03), ((.02, q * .17, .04), .035)]), ['legU' + k, 'legL' + k, 'foot' + k]), (chain([((.24, q * .11, .78), .055), ((.3, q * .2, .63), .034), ((.4, q * .18, .57), .026), ((.48, q * .16, .55), .022)]), ['armU' + k, 'armL' + k])]
        P += [(chain([((.02, q * .17, .035), .028), ((.13, q * (.17 + f * .06), .025), .02), ((.2, q * (.17 + f * .08), .008), .005)]), ['foot' + k]) for f in (-1, 0, 1)] + [(chain([((.48, q * .16, .55), .014), ((.57, q * (.15 + f * .04), .5), .003)]), ['armL' + k]) for f in (-1, 0, 1)]
    r.add(P, skin, .012, .006, .05); r.add([(ball((.26 - i * .13, 0, .72 - i * .02 + (i == 0) * .03), .12 - .008 * i, (1, .75, .55)), ['chest', 'root'] if i < 2 else ['root']) for i in range(4)], belly, 0)
    r.add([(film([(.42 - i * .13, 0, 1.12 - .09 * i if i < 3 else .86), (.36 - i * .13, 0, 1.28 - .1 * i if i < 3 else 1.02 - .01 * i), (.27 - i * .13, 0, 1.1 - .09 * i if i < 3 else .94), (.3 - i * .13, 0, .98 - .09 * i if i < 3 else .84)]), ['neck' if i < 1 else 'chest' if i < 2 else 'root' if i < 4 else f't{min(3, (i - 4) // 2)}']) for i in range(11)] + [(film([(-1.1, 0, .86), (-1.32, 0, 1.06), (-1.46, 0, 1.0), (-1.34, 0, .86), (-1.44, 0, .7), (-1.24, 0, .76)]), ['t3'])], fin, 0)
    r.add([(film([(.44, q * .07, 1.12 - .06 * i), (.3 - .03 * i, q * (.25 - .02 * i), 1.2 - .1 * i), (.27 - .02 * i, q * (.2 - .01 * i), 1.1 - .1 * i), (.4, q * .07, 1.05 - .05 * i)]), ['neck', 'head']) for i in range(3) for q in (1, -1)], gill, 0)
    r.add([(chain([((.6 + .045 * i, q * (.06 - .009 * i), 1.075), .01), ((.61 + .045 * i, q * (.06 - .009 * i), 1.02), .002)]), ['head']) for i in range(5) for q in (1, -1)] + [(chain([((.62 + .045 * i, q * (.05 - .008 * i), 1.015), .008), ((.63 + .045 * i, q * (.05 - .008 * i), 1.065), .002)]), ['jaw']) for i in range(4) for q in (1, -1)] + [(chain([((-.02, q * .15, .07), .02), ((.04, q * .13, .15), .016), ((.1, q * .13, .09), .003)]), ['foot' + k]) for q, k in SIDES], tooth, 0)
    r.add([(ball((.585, q * .078, 1.16), .026), ['head']) for q in (1, -1)], eye, 0)
    def tail(d, t, k, back=0): d.update({f't{i}': (back, 0, k * sin(t * 2 * pi - 1 - i * .7)) for i in range(4)}); return d
    def walk(t):
        p = t * 2 * pi; g, c = sin(p), cos(p); return tail({'root': (-.08 + .03 * sin(2 * p), .06 * g, .1 * g), 'chest': (.02, 0, -.1 * g), 'neck': (.06 * sin(2 * p + 1), 0, 0), 'head': (-.04 * sin(2 * p + 1), 0, .06 * g), 'jaw': (-.12, 0, 0), 'armU+': (.2 + .2 * g, 0, 0), 'armU-': (.2 - .2 * g, 0, 0),
            'legU+': (.62 * g, 0, 0), 'legL+': (-.6 * max(0, c), 0, 0), 'foot+': (.5 * max(0, c) - .25 * g, 0, 0), 'legU-': (-.62 * g, 0, 0), 'legL-': (-.6 * max(0, -c), 0, 0), 'foot-': (.5 * max(0, -c) + .25 * g, 0, 0)}, t, .14)
    def idle(t): p = t / (4 / 6) * 2 * pi; return tail({'neck': (.1 + .05 * sin(p), 0, .2 * sin(p)), 'head': (0, .35 * sin(p), .25 * sin(p)), 'jaw': (-.06 - .06 * sin(p), 0, 0), 'chest': (.02 * sin(p), 0, 0)}, t, .1)  # head cocked, first one way, then the other
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return tail({'root': (-.2 * e, 0, 0), 'chest': (-.1 * e, 0, 0), 'neck': (-.55 * b, 0, 0), 'head': (.4 * b, .2 * b, 0), 'jaw': (-.95 * b - .08, 0, 0), 'armU+': (.9 * e, .3 * e, 0), 'armU-': (.9 * e, -.3 * e, 0), 'legU+': (.55 * e, 0, 0), 'legU-': (-.5 * e, 0, 0), 'legL-': (-.2 * e, 0, 0)}, t, .12, .08 * e)
    return r, dict(px=176, units=2.95, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 13, walk, 8, 1.7), 'lunge': (5, 15, lunge, 8)}), {'eyes': [.6, .078, 1.17]}

def aligrat():  # a dog-sized rat that ended in a crocodile: long jaws, a bald ringed tail, wet fur in between
    fur = mat('afur', (.03, .03, .02), (.2, .18, .11), 24, 1.); hide = mat('ahide', (.05, .07, .035), (.25, .3, .16), 15, .8); bald = mat('abald', (.24, .13, .11), (.56, .37, .32), 18, .5, .12); tooth = mat('atooth', (.62, .58, .45), (.9, .86, .7), 12, .1); claw = mat('aclaw', (.04, .035, .03), (.14, .12, .1), 10, .2); gum = mat('agum', (.2, .03, .03), (.45, .12, .1), 14, .3)
    T = [(-.62, .44), (-.86, .34), (-1.1, .24), (-1.34, .17), (-1.58, .14)]; J = {'root': (None, (-.45, 0, .5), (-.12, 0, .56)), 'chest': ('root', (-.08, 0, .56), (.28, 0, .52)), 'neck': ('chest', (.32, 0, .54), (.5, 0, .56)), 'head': ('neck', (.52, 0, .56), (1.2, 0, .5)), 'jaw': ('head', (.6, 0, .46), (1.18, 0, .42)),
        'armU+': ('chest', (.24, .2, .5), (.18, .26, .28)), 'armL+': ('armU+', (.18, .26, .28), (.28, .27, .04)), 'legU+': ('root', (-.42, .19, .5), (-.24, .27, .3)), 'legL+': ('legU+', (-.24, .27, .3), (-.46, .27, .12)), 'foot+': ('legL+', (-.46, .27, .11), (-.28, .28, .03))}
    for i in range(4): J[f't{i}'] = ('root' if i == 0 else f't{i-1}', (T[i][0], 0, T[i][1]), (T[i + 1][0], 0, T[i + 1][1]))
    r = Rig(sided(J)); P = [(chain([((-.6, 0, .46), .16), ((-.42, 0, .53), (.23, .24)), ((-.14, 0, .58), (.24, .23)), ((.12, 0, .56), (.23, .22)), ((.34, 0, .55), .18), ((.52, 0, .57), .14)]), ['root', 'chest', 'neck'])]
    for q, k in SIDES: P += [(chain([((.22, q * .16, .5), .13), ((.18, q * .25, .3), .075), ((.23, q * .265, .15), .05), ((.28, q * .27, .05), .05)]), ['armU' + k, 'armL' + k]), (chain([((-.42, q * .16, .48), .17), ((-.26, q * .25, .31), .1), ((-.38, q * .27, .19), .055), ((-.46, q * .27, .1), .045), ((-.32, q * .28, .04), .045)]), ['legU' + k, 'legL' + k, 'foot' + k])]
    r.add(P, fur, .014, .016, .025, 1)
    r.add([(chain([((.18 - .13 * i + .05 * cos(j * 1.9 + i), .2 * sin(a) * 1.05, .57 + .2 * cos(a)), .024), ((.02 - .13 * i, .27 * sin(a), .55 + .24 * cos(a)), .016), ((-.08 - .13 * i, .29 * sin(a), .5 + .22 * cos(a)), .003)]), ['chest'] if i < 2 else ['root']) for i in range(5) for j, a in enumerate([-1.5, -1., -.5, 0, .5, 1., 1.5])], fur, .008, .006, .02, 1)  # wet tufts
    r.add([(chain([((.5, 0, .59), .13), ((.62, 0, .62), (.095, .125)), ((.76, 0, .565), (.055, .09)), ((.98, 0, .53), (.042, .07)), ((1.16, 0, .53), (.045, .078)), ((1.23, 0, .525), (.03, .05))]), ['head']), (chain([((.54, 0, .49), .09), ((.72, 0, .455), (.04, .085)), ((.98, 0, .44), (.03, .064)), ((1.17, 0, .44), (.026, .06))]), ['jaw'])] + [(ball((1.19, q * .035, .57), .024), ['head']) for q in (1, -1)] + [(ball((.62, q * .085, .69), .048, (1.1, .8, .8)), ['head']) for q in (1, -1)], hide, .01, .012, .025, 2)
    r.add([(chain([((.3 - .13 * i, q * .05, .74 - .012 * i), .03), ((.24 - .13 * i, q * .055, .83 - .012 * i), .004)]), ['chest'] if i < 3 else ['root']) for i in range(7) for q in (1, -1)], hide, 0)  # a double row of scutes down the back
    r.add([(chain([((-.56, 0, .46), .085), ((-.86, 0, .34), .06), ((-1.1, 0, .24), .046), ((-1.34, 0, .17), .034), ((-1.58, 0, .14), .012)]), ['root', 't0', 't1', 't2', 't3']), *[(ball((.46, q * .15, .73), .075, (.35, 1, 1.15)), ['head']) for q in (1, -1)], *[(tube((T[0][0] - .06 * i, 0, .43 - .021 * i), (T[0][0] - .06 * i - .02, 0, .422 - .021 * i), .072 - .0025 * i), [f't{min(3, i // 4)}']) for i in range(14)]], bald, .01, .004, .03, 2)
    r.add([(chain([((.72 + .062 * i, q * (.085 - .003 * i + .012 * (i % 3 == 0)), .53), .014), ((.725 + .062 * i, q * (.09 - .003 * i), .44 - .02 * (i % 3 == 0)), .002)]), ['head']) for i in range(8) for q in (1, -1)] + [(chain([((.75 + .062 * i, q * (.075 - .002 * i), .455), .012), ((.755 + .062 * i, q * (.085 - .002 * i), .55 + .02 * (i % 3 == 1)), .002)]), ['jaw']) for i in range(7) for q in (1, -1)], tooth, 0)
    r.add([(chain([((.3, q * (.27 + f * .035), .04), .018), ((.4, q * (.27 + f * .055), .012), .003)]), ['armL' + k]) for q, k in SIDES for f in (-1, 0, 1)] + [(chain([((-.3, q * (.28 + f * .035), .035), .018), ((-.18, q * (.28 + f * .055), .012), .003)]), ['foot' + k]) for q, k in SIDES for f in (-1, 0, 1)] + [(ball((.665, q * .108, .7), .02), ['head']) for q in (1, -1)], claw, 0); r.add([(ball((.86, 0, .475), .06, (3.4, .8, .25)), ['jaw'])], gum, .008, .002)
    def tail(d, t, k, up=0): d.update({f't{i}': (up, 0, k * sin(t * 2 * pi - 1 - i * .8)) for i in range(4)}); return d
    def walk(t):
        p = t * 2 * pi; g, c = sin(p), cos(p); return tail({'root': (.02 * sin(2 * p), .05 * g, .08 * g), 'chest': (.02 * sin(2 * p + 1), 0, -.12 * g), 'neck': (.05 + .04 * sin(2 * p), 0, .06 * g), 'head': (0, 0, .08 * g), 'jaw': (-.1 - .05 * sin(2 * p), 0, 0), 'armU+': (.5 * g, 0, 0), 'armL+': (-.5 * max(0, c), 0, 0), 'armU-': (-.5 * g, 0, 0), 'armL-': (-.5 * max(0, -c), 0, 0),
            'legU+': (-.5 * g, 0, 0), 'legL+': (.35 * max(0, -c), 0, 0), 'legU-': (.5 * g, 0, 0), 'legL-': (.35 * max(0, c), 0, 0)}, t, .2)
    def idle(t): p = t / (4 / 6) * 2 * pi; return tail({'neck': (.12 + .03 * sin(p), 0, .1 * sin(p)), 'head': (.04 * sin(p), .16 * sin(p), .1 * sin(p)), 'jaw': (-.16 - .1 * sin(p), 0, 0), 'chest': (.025 * sin(p), 0, 0)}, t, .3, .06)  # panting, and its tail goes
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return tail({'root': (-.05 * e, 0, 0), 'chest': (.12 * e, 0, 0), 'neck': (.2 * b, 0, 0), 'head': (.3 * b, .5 * b, 0), 'jaw': (-1. * b - .1, 0, 0), 'armU+': (.6 * e, .15 * e, 0), 'armU-': (.6 * e, -.15 * e, 0), 'legU+': (-.4 * e, 0, 0), 'legU-': (-.4 * e, 0, 0)}, t, .25)
    return r, dict(px=192, units=3.2, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 10, walk, 8, 1.8), 'lunge': (5, 14, lunge, 8)}), {'eyes': [.67, .108, .72]}

def pearlsiren():  # from the waist up an ivory carving in a bodice of scales, with eels for hair. The waterline (iso.js `sunk`) hides the rest: a mass of mottled arms
    ivory = mat('ivory', (.62, .55, .45), (.9, .85, .75), 6, .12, .15); scale = mat('sscale', (.02, .09, .085), (.12, .33, .29), 30, .9); hair = mat('eel', (.015, .035, .035), (.1, .17, .15), 22, .5); arm = mat('sarm', (.03, .09, .04), (.25, .38, .14), 7, .6, .1); cup = mat('scup', (.45, .4, .3), (.72, .66, .5), 14, .3); dark = mat('sdark', (.01, .02, .022), (.03, .05, .05), 10, .1); pearl = mat('pearl', (.8, .78, .74), (.98, .96, .92), 4, 0)
    N, A = 11, 8; J = {'root': (None, (0, 0, .5), (0, 0, .62)), 'spine': ('root', (0, 0, .64), (.01, 0, .92)), 'chest': ('spine', (.01, 0, .92), (.02, 0, 1.16)), 'head': ('chest', (.02, 0, 1.22), (.04, 0, 1.44)), 'armU+': ('chest', (.01, .16, 1.13), (.0, .24, .86)), 'armL+': ('armU+', (.0, .24, .86), (.16, .27, .64)), 'hand+': ('armL+', (.16, .27, .64), (.3, .25, .56))}
    J = sided(J); hairs = []
    for i in range(N):
        a = (i / (N - 1) - .5) * 4.6 + pi; c, s = cos(a), sin(a); h = [(.02 + .08 * c, .085 * s, 1.5), (.02 + .19 * c, .2 * s, 1.52 - .05 * (i % 2)), (.0 + .29 * c, .29 * s, 1.36 - .1 * (i % 3)), (-.02 + .36 * c, .37 * s, 1.2 - .1 * (i % 2)), (-.02 + .45 * c, .45 * s, 1.2 + .06 * (i % 3))]; hairs.append(h)
        J[f'h{i}'] = ('head', h[0], h[2]); J[f'i{i}'] = (f'h{i}', h[2], h[4])
    arms = []
    for i in range(A):
        a = (i + .5) / A * 2 * pi; c, s = cos(a), sin(a); L = [(.1 * c, .1 * s, .48), (.26 * c, .26 * s, .3), (.46 * c, .46 * s, .12), (.68 * c, .68 * s, .07), (.9 * c - .08 * s, .9 * s + .08 * c, .12), (1.02 * c - .2 * s, 1.02 * s + .2 * c, .22)]; arms.append(L); J[f'a{i}'] = ('root', L[0], L[2]); J[f'b{i}'] = (f'a{i}', L[2], L[3]); J[f'c{i}'] = (f'b{i}', L[3], L[5])
    r = Rig(J)
    r.add([(chain([((.01, 0, 1.14), (.085, .14)), ((.015, 0, 1.2), .06), ((.02, 0, 1.3), .05)]), ['chest', 'head']), (ball((.03, 0, 1.4), .1, (.95, .84, 1.2)), ['head']), (ball((.065, 0, 1.335), .05, (.9, .85, 1)), ['head']), (ball((.128, 0, 1.385), .014, (1, .8, 1.6)), ['head'])] + [(chain([((.0, q * .12, 1.15), .058), ((.0, q * .175, 1.12), .054), ((-.005, q * .225, .98), .042), ((.0, q * .24, .86), .036), ((.09, q * .26, .74), .033), ((.17, q * .27, .63), .026)]), ['armU' + k, 'armL' + k]) for q, k in SIDES] + [(ball((.2, q * .268, .6), .034, (1.2, .8, .7)), ['hand' + k]) for q, k in SIDES] + [(chain([((.21, q * (.24 + f * .018), .6), .012), ((.29, q * (.22 + f * .026), .57), .01), ((.36, q * (.215 + f * .028), .53), .004)]), ['hand' + k]) for q, k in SIDES for f in range(4)], ivory, .009, .002, .05, 3)
    r.add([(chain([((0, 0, .5), (.14, .17)), ((0, 0, .66), (.12, .15)), ((.0, 0, .82), (.095, .12)), ((.012, 0, .96), (.115, .14)), ((.02, 0, 1.06), (.12, .15)), ((.01, 0, 1.12), (.08, .125))]), ['root', 'spine', 'chest'])], scale, .011, .012, .02, 1)
    r.add([(chain([(p, w) for p, w in zip(h, (.03, .034, .03, .024, .02))]), ['head', f'h{i}', f'i{i}']) for i, h in enumerate(hairs)] + [(ball((h[4][0], h[4][1], h[4][2]), .03, (1.2, 1, .8)), [f'i{i}']) for i, h in enumerate(hairs)] + [(ball((-.005, 0, 1.47), .11, (1.02, .96, .95)), ['head'])], hair, .009, .005, .02, 2)
    r.add([(chain([(p, w) for p, w in zip(L, (.12, .1, .078, .055, .035, .01))]), ['root', f'a{i}', f'b{i}', f'c{i}']) for i, L in enumerate(arms)] + [(ball((0, 0, .44), .2, (1, 1, .8)), ['root'])], arm, .013, .012, .04, 2)
    r.add([(ball((L[k][0] * (1 - w) + L[k + 1][0] * w, L[k][1] * (1 - w) + L[k + 1][1] * w, L[k][2] * (1 - w) + L[k + 1][2] * w + .05 - .012 * k), .02 - .003 * k, (1, 1, .5)), [f'{"abc"[min(2, max(0, k - 1))]}{i}']) for i, L in enumerate(arms) for k in range(1, 5) for w in (.15, .5, .85)], cup, 0)
    r.add([(ball((.112, q * .036, 1.415), .0165, (.6, 1.2, .75)), ['head']) for q in (1, -1)] + [(ball((.115, 0, 1.33), .014, (.6, 1.5, .8)), ['head'])], dark, 0); r.add([(ball((.02 + .1 * cos(a), .115 * sin(a), 1.165 - .03 * cos(a)), .015), ['chest']) for a in [i / 14 * 2 * pi for i in range(14)]] + [(ball((.09 * cos(a) + .02, .09 * sin(a), 1.53), .014), ['head']) for a in [-1.2 + .4 * i for i in range(7)]], pearl, 0)
    def drift(d, t, k, w, up=0, hang=0):  # hang: her arms trail straight down below her, so that above the water nothing shows but the woman
        for i in range(N): p = (t + i * .29) * 2 * pi; d[f'h{i}'] = (.16 * sin(p), .16 * cos(p), .1 * sin(p)); d[f'i{i}'] = (.3 * sin(p - 1.2), .2 * cos(p - 1.2), .3 * sin(p - 1.2))
        for i in range(A): a = (i + .5) / A * 2 * pi; p = (t + i * .37) * 2 * pi; v = k * sin(p) + up - .95 * hang; d[f'a{i}'] = (v * cos(a), v * sin(a), w * sin(p)); v = k * 1.4 * sin(p - 1) - .5 * hang; d[f'b{i}'] = (v * cos(a), v * sin(a), w * sin(p - 1)); v -= .35 * hang; d[f'c{i}'] = (v * cos(a), v * sin(a), 1.6 * w * sin(p - 2))
        return d
    def under(t): p = t * 2 * pi; return drift({'_z': 0, 'spine': (-.06, .04 * sin(p), 0), 'head': (.05, .06 * sin(p), 0), 'armU+': (.2 + .1 * sin(p), .25, 0), 'armU-': (.2 - .1 * sin(p), -.25, 0), 'armL+': (.3, 0, 0), 'armL-': (.3, 0, 0)}, t, .14, .2)
    def walk(t): p = t * 2 * pi; return drift({'_z': 0, 'spine': (-.06, .04 * sin(p), 0), 'head': (.05, .06 * sin(p), 0), 'armU+': (.2 + .1 * sin(p), .25, 0), 'armU-': (.2 - .1 * sin(p), -.25, 0), 'armL+': (.3, 0, 0), 'armL-': (.3, 0, 0)}, t, .06, .1, 0, 1)
    def sing(t): p = t / (4 / 6) * 2 * pi; return drift({'_z': 0, 'spine': (.05, .07 * sin(p), .1 * sin(p)), 'chest': (.05, 0, 0), 'head': (.1, .14 * sin(p), 0), 'armU+': (.7 + .12 * sin(p), .3, 0), 'armU-': (.7 - .12 * sin(p), -.3, 0), 'armL+': (.5, 0, 0), 'armL-': (.5, 0, 0), 'hand+': (.4 * sin(p), 0, 0), 'hand-': (-.4 * sin(p), 0, 0)}, t, .05, .08, 0, 1)
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return drift({'_z': 0, 'spine': (-.3 * e, 0, 0), 'chest': (-.15 * e, 0, 0), 'head': (.35 * e, .2 * b, 0), 'armU+': (1.5 * e, .3 * (1 - e), 0), 'armU-': (1.5 * e, -.3 * (1 - e), 0), 'armL+': (.2 + .4 * b, 0, 0), 'armL-': (.2 + .4 * b, 0, 0), 'hand+': (.6 * b, 0, 0), 'hand-': (.6 * b, 0, 0)}, t * .6, .12, .2, .5 * e)
    return r, dict(px=192, units=2.7, foot=.24, anims={'freeze': (4, 3, sing, 8), 'walk': (8, 7, walk, 8, 1.2), 'under': (8, 7, under, 8, 1.2), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.125, .036, 1.42], 'sunk': .8}

def wight():  # she froze on her feet: a stiff dress gone to ice at the hem, hair in one frozen sheet, fingers like icicles
    skin = mat('wskin', (.36, .45, .52), (.72, .82, .88), 8, .4, .15); cloth = mat('wcloth', (.2, .26, .32), (.55, .64, .72), 14, .9); hair = mat('whair', (.55, .62, .68), (.9, .94, .97), 34, .8); ice = mat('wice', (.55, .75, .88), (.93, .98, 1.), 7, .3); void = mat('wvoid', (.008, .015, .025), (.03, .05, .075), 10, .1)
    N = 10; J = {'root': (None, (0, 0, .9), (0, 0, 1.)), 'spine': ('root', (0, 0, 1.), (.02, 0, 1.22)), 'chest': ('spine', (.02, 0, 1.22), (.05, 0, 1.42)), 'head': ('chest', (.06, 0, 1.46), (.12, 0, 1.66)), 'veil': ('head', (.0, 0, 1.62), (-.14, 0, 1.1)), 'armU+': ('chest', (.03, .16, 1.38), (.03, .23, 1.1)), 'armL+': ('armU+', (.03, .23, 1.1), (.24, .2, .94)), 'hand+': ('armL+', (.24, .2, .94), (.44, .18, .86))}
    J = sided(J)
    for i in range(N): a = i / N * 2 * pi; J[f'c{i}'] = ('root', (.12 * cos(a), .14 * sin(a), .9), (.27 * cos(a) - .05, .27 * sin(a), .12))
    r = Rig(J); P = [(chain([((0, 0, .88), (.13, .15)), ((.0, 0, 1.06), (.095, .125)), ((.025, 0, 1.26), (.115, .15)), ((.04, 0, 1.39), (.075, .13))]), ['root', 'spine', 'chest'])]
    for i in range(N):
        a = i / N * 2 * pi; c, s = cos(a), sin(a); P.append((chain([((.1 * c, .12 * s, .94), .062), ((.17 * c - .01, .19 * s, .66), .066), ((.24 * c - .03, .25 * s, .36), .07), ((.3 * c - .06, .3 * s, .12 + .05 * (i % 2)), .05)]), [f'c{i}']))
    P += [(chain([((.02, q * .13, 1.38), .06), ((.03, q * .2, 1.24), .056), ((.03, q * .23, 1.1), .055), ((.12, q * .22, 1.02), .06), ((.19, q * .21, .95), .03)]), ['armU' + k, 'armL' + k]) for q, k in SIDES]; r.add(P, cloth, .012, .014, .03, 2)
    r.add([(chain([((.045, 0, 1.4), .05), ((.07, 0, 1.52), .042)]), ['chest', 'head']), (ball((.105, 0, 1.6), .092, (1, .82, 1.22)), ['head']), (ball((.14, 0, 1.52), .045, (.9, .85, 1.1)), ['head'])] + [(ball((.245, q * .2, .935), .036, (1.2, .8, .8)), ['hand' + k]) for q, k in SIDES], skin, .009, .004, .04, 2)
    r.add([(ball((.178, q * .034, 1.61), .021, (.5, 1, 1)), ['head']) for q in (1, -1)] + [(ball((.18, 0, 1.52), .018, (.5, .9, 1.9)), ['head'])], void, 0)
    r.add([(ball((.07, 0, 1.64), .107, (1, .95, 1.02)), ['head'])] + [(chain([((.08 + .06 * cos(a), .09 * sin(a), 1.7), .03), ((.0 + .13 * cos(a), .13 * sin(a), 1.5), .032), ((-.05 + .14 * cos(a), .16 * sin(a), 1.25), .028), ((-.1 + .15 * cos(a), .18 * sin(a), .98 - .1 * sin(j * 2.1)), .006)]), ['head', 'veil']) for j, a in enumerate([1.05 + .3 * i for i in range(15)])], hair, .008, .006, .025, 1)
    I = [(chain([((.26, q * (.175 + f * .018), .93), .013), ((.36, q * (.16 + f * .028), .89), .011), ((.52, q * (.15 + f * .034), .8), .002)]), ['hand' + k]) for q, k in SIDES for f in range(4)]
    for i in range(N * 2): a = i / N * pi; c, s = cos(a), sin(a); I.append((chain([((.28 * c - .05, .28 * s, .3), .024), ((.33 * c - .07, .33 * s, .12), .02), ((.36 * c - .09, .36 * s, -.06 - .08 * (i % 3)), .002)]), [f'c{(i // 2) % N}']))
    I += [(chain([((-.02, q * (.08 + .05 * i), 1.42), .02), ((-.08 - .03 * i, q * (.12 + .07 * i), 1.56 + .05 * (i == 1)), .003)]), ['chest']) for q in (1, -1) for i in range(3)]; r.add(I, ice, .006, .001)
    def hem(d, t, k, back=0):
        for i in range(N): a = i / N * 2 * pi; w = .04 + k * sin((t + i * .3) * 2 * pi); d[f'c{i}'] = (w * cos(a) - back, w * sin(a), 0)
        return d
    def walk(t): p = t * 2 * pi; return hem({'_z': .12 + .02 * sin(p), 'root': (-.05, .025 * sin(p), 0), 'spine': (-.1, 0, .05 * sin(p)), 'head': (-.02, .16 + .05 * sin(p), 0), 'veil': (-.15 + .05 * sin(p - 1), 0, 0), 'armU+': (.35 + .05 * sin(p), .05, 0), 'armU-': (.15 - .05 * sin(p), -.05, 0), 'armL+': (.3, 0, 0), 'armL-': (.1, 0, 0), 'hand+': (.1 * sin(p), 0, 0)}, t, .05, .1)
    def still(t): return hem({'_z': .12, 'spine': (-.03, 0, .02 * sin(t * 9)), 'head': (.02, .22 + .03 * sin(t * 9), 0), 'veil': (-.05, 0, 0), 'armU+': (.3, .08, 0), 'armU-': (.25, -.08, 0), 'armL+': (.35, 0, 0), 'armL-': (.3, 0, 0)}, t, .012)
    def up(e): return {'_z': .12 + .12 * e, 'root': (.06 * e, 0, 0), 'spine': (.14 * e, 0, 0), 'chest': (.1 * e, 0, 0), 'head': (.1 * e, .16 * (1 - e), 0), 'veil': (-.5 * e, 0, 0), 'armU+': (.35 + 1.7 * e, .05 + .5 * e, 0), 'armU-': (.15 + 1.9 * e, -.05 - .5 * e, 0), 'armL+': (.3 + .4 * e, 0, 0), 'armL-': (.1 + .6 * e, 0, 0), 'hand+': (.4 * e, 0, 0), 'hand-': (.4 * e, 0, 0)}
    def rear(t): return hem(up(ease(t)), t, .05, .05)
    def lunge(t): e = ease(min(1, t * 1.5)); d = up(1 - .6 * e); d.update({'spine': (.14 - .45 * e, 0, 0), 'head': (.3 * e, 0, 0), 'armU+': (2.05 - .75 * e, .55 - .5 * e, 0), 'armU-': (2.05 - .75 * e, -.55 + .5 * e, 0)}); return hem(d, t, .06, .3 * e)
    return r, dict(px=176, units=2.6, anims={'freeze': (4, 2, still, 8), 'walk': (8, 5, walk, 8, .9), 'wind': (4, 5, rear, 8), 'lunge': (5, 12, lunge, 8)}), {'eyes': [.19, .034, 1.62]}

def undine():  # a ball of water that keeps turning: ropes of current wound round it, spray flung off, and now and then a drowned face pushing out
    deep = mat('udeep', (.012, .07, .11), (.05, .25, .33), 5, .5); cur = mat('ucur', (.07, .3, .4), (.36, .68, .76), 9, .4); foam = mat('ufoam', (.5, .75, .82), (.92, 1., 1.), 16, .3); void = mat('uvoid', (.002, .012, .02), (.008, .035, .05), 9, .1)
    R, Z, N = .5, .86, 7; J = {'root': (None, (0, 0, Z), (0, 0, Z + .1)), 'core': ('root', (0, 0, Z), (.3, 0, Z)), 'face': ('root', (.3, 0, Z), (.56, 0, Z)), 'jaw': ('face', (.4, 0, Z - .1), (.54, 0, Z - .22)), 'armU+': ('root', (.12, .42, Z), (.3, .68, Z - .04)), 'armL+': ('armU+', (.3, .68, Z - .04), (.66, .6, Z - .16)), 'spray': ('root', (0, 0, Z), (0, 0, Z + .5)), 'drip': ('root', (0, 0, Z - .4), (0, 0, .1))}
    J = sided(J); 
    for i in range(N): J[f'r{i}'] = ('root', (0, 0, Z), (.01, 0, Z + .01))
    r = Rig(J); r.add([(ball((0, 0, Z), R * .93, (1, 1, .97)), ['core'])], deep, .02, .03, .16, 2)
    def turn(p, i):  # each current lies on its own slant, round the way it is facing, so that the face stays clear
        a, b = .28 * sin(i * 2.1), .28 * cos(i * 1.7); y, z, x = p; x = .75 * x - .34 + .1 * i; k = max(.35, 1 - (x / R) ** 2) ** .5; y, z = y * k, z * k; x, y = x * cos(a) - y * sin(a), x * sin(a) + y * cos(a); x, z = x * cos(b) - z * sin(b), x * sin(b) + z * cos(b); return (x, y, z + Z)
    ropes = lambda i, w0, lo, hi, k=1.: chain([(turn(((R * k + .03 * sin(3 * u)) * cos(u), (R * k + .03 * sin(3 * u)) * sin(u), .16 * sin(u * .5 + i)), i), max(.006, w0 * sin((u - lo) / (hi - lo) * pi) ** .7)) for u in [lo + (hi - lo) * j / 13 for j in range(14)]])
    r.add([(ropes(i, .088, i * 1.3, i * 1.3 + 4.4), [f'r{i}']) for i in range(N)] + [(chain([((.02, q * .3, Z - .02), .15), ((.12, q * .5, Z), .11), ((.3, q * .67, Z - .04), .075), ((.5, q * .68, Z - .12), .06), ((.68, q * .6, Z - .16), .045)]), ['root', 'armU' + k, 'armL' + k]) for q, k in SIDES] + [(chain([((.68, q * .6, Z - .16), .024), ((.8, q * (.52 + f * .06), Z - .2), .018), ((.92, q * (.46 + f * .07), Z - .28), .003)]), ['armL' + k]) for q, k in SIDES for f in range(4)], cur, .014, .012, .05, 2)
    r.add([(ropes(i, .013, i * 1.3 + .8, i * 1.3 + 3.2, 1.16), [f'r{i}']) for i in range(N)] + [(ball((.62 * cos(i * 2.4) * (1 + .15 * (i % 3)), .62 * sin(i * 2.4) * (1 + .15 * (i % 3)), Z + .5 * sin(i * 1.7)), .02 + .012 * (i % 3)), ['spray']) for i in range(26)], foam, .008, .002)
    r.add([(chain([((.12 * cos(i * 1.5), .12 * sin(i * 1.5), Z - .36), .1), ((.1 * cos(i * 1.5 + .5), .1 * sin(i * 1.5 + .5), Z - .56), .05), ((.05 * cos(i * 1.5 + 1), .05 * sin(i * 1.5 + 1), .1), .012)]), ['root', 'drip']) for i in range(4)], cur, .013, .006, .04, 2)
    X = .1; r.add([(ball((.36 + X, 0, Z + .03), .27, (.72, .82, 1.15)), ['face']), (chain([((.5 + X, 0, Z + .13), .03), ((.585 + X, 0, Z + .0), .042)]), ['face']), (chain([((.44 + X, .2, Z + .15), .035), ((.545 + X, .08, Z + .175), .046), ((.545 + X, -.08, Z + .175), .046), ((.44 + X, -.2, Z + .15), .035)]), ['face']), (ball((.43 + X, 0, Z - .22), .13, (.8, .9, .7)), ['jaw'])] + [(ball((.47 + X, q * .13, Z - .03), .07, (.8, .9, .9)), ['face']) for q in (1, -1)], cur, .012, .008, .06, 2)
    r.add([(ball((.53 + X, q * .098, Z + .085), .058, (.6, 1, .85)), ['face']) for q in (1, -1)] + [(ball((.535 + X, 0, Z - .13), .075, (.55, .85, 1.35)), ['jaw'])], void, 0)
    def swirl(d, t, k=1):
        for i in range(N): d[f'r{i}'] = (.12 * sin(t * 2 * pi + i), (1 if i % 2 else -1) * t * k * 2 * pi, .12 * cos(t * 2 * pi + i))
        d['spray'] = (.1 * sin(t * 2 * pi), 0, t * k * 2 * pi); d['drip'] = (.2 * sin(t * 2 * pi), .2 * cos(t * 2 * pi), 0); d.setdefault('_z', -.0); return d
    def walk(t): p = t * 2 * pi; return swirl({'root': (-.08, .05 * sin(p), 0), 'face': (.05 * sin(p), .08 * sin(p + 1), 0), 'jaw': (-.25 - .2 * sin(p), 0, 0), 'armU+': (.1 * sin(p), .1 * cos(p), .2 * sin(p)), 'armU-': (-.1 * sin(p), .1 * cos(p), .2 * sin(p)), 'armL+': (.2 * sin(p - 1), 0, 0), 'armL-': (-.2 * sin(p - 1), 0, 0)}, t)
    def idle(t): return walk(t * 6 / 4)
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return swirl({'root': (-.25 * e, 0, 0), 'face': (0, .15 * b, 0), 'jaw': (-1.1 * b, 0, 0), 'armU+': (.7 * b, 0, -.7 * e), 'armU-': (.7 * b, 0, .7 * e), 'armL+': (-.6 * b, 0, -.3 * e), 'armL-': (-.6 * b, 0, .3 * e)}, t, .6)
    return r, dict(px=192, units=2.8, anims={'freeze': (4, 5, idle, 8), 'walk': (8, 9, walk, 8, 1.6), 'lunge': (5, 13, lunge, 8)}), {'eyes': [.66, .098, Z + .09]}

CAST.update(mongilesis=mongilesis, aligrat=aligrat, pearlsiren=pearlsiren, wight=wight, undine=undine)

def shardshedder():  # a slow, low rock-eater the size of a sow: smooth stone hide, a broad scraping snout, no eyes, and far too much crystal on its back
    hide = mat('shide', (.09, .085, .13), (.3, .28, .38), 9, .5, .05); belly = mat('sbelly', (.2, .17, .25), (.42, .37, .46), 10, .3); gem = mat('sgem', (.2, .42, .55), (.62, .9, .95), 6, .15); deep = mat('sgemd', (.14, .22, .5), (.42, .5, .88), 6, .15); claw = mat('sclaw', (.35, .33, .4), (.7, .68, .75), 9, .15)
    r = Rig(sided({'root': (None, (-.3, 0, .42), (.05, 0, .48)), 'chest': ('root', (.05, 0, .48), (.42, 0, .42)), 'neck': ('chest', (.42, 0, .42), (.6, 0, .34)), 'head': ('neck', (.6, 0, .34), (.95, 0, .2)),
        'fU+': ('chest', (.3, .22, .36), (.28, .3, .18)), 'fL+': ('fU+', (.28, .3, .18), (.36, .31, .03)), 'bU+': ('root', (-.34, .22, .38), (-.26, .31, .2)), 'bL+': ('bU+', (-.26, .31, .2), (-.36, .32, .03)), 'tail': ('root', (-.55, 0, .36), (-.95, 0, .14))}))
    r.add([(chain([((-.6, 0, .34), .14), ((-.38, 0, .42), (.29, .26)), ((-.06, 0, .47), (.35, .3)), ((.24, 0, .44), (.31, .27)), ((.46, 0, .39), .2), ((.6, 0, .34), .15)]), ['root', 'chest', 'neck']), (chain([((-.55, 0, .34), .12), ((-.75, 0, .24), .08), ((-.95, 0, .13), .03)]), ['tail'])]
        + [(chain([((.3, q * .2, .36), .13), ((.29, q * .29, .19), .095), ((.34, q * .31, .06), .1)]), ['fU' + k, 'fL' + k]) for q, k in SIDES] + [(chain([((-.34, q * .2, .38), .15), ((-.27, q * .3, .2), .1), ((-.33, q * .32, .06), .1)]), ['bU' + k, 'bL' + k]) for q, k in SIDES], hide, .015, .012, .05, 2)
    r.add([(chain([((.56, 0, .36), .15), ((.72, 0, .3), (.15, .13)), ((.86, 0, .22), (.17, .09)), ((.97, 0, .15), (.16, .05))]), ['head'])] + [(chain([((.74, q * .1, .4), .03), ((.8, q * .12, .37), .035), ((.86, q * .11, .32), .02)]), ['head']) for q in (1, -1)], belly, .012, .008, .04, 2)  # two folds where eyes would have been
    r.add([(chain([((.38 + .02 * abs(i), q * (.31 + .05 * i), .05), .028), ((.48 + .02 * abs(i), q * (.31 + .07 * i), .01), .006)]), ['fL' + k]) for q, k in SIDES for i in (-1, 0, 1)] + [(chain([((.96, .045 * i, .14), .016), ((1.03, .05 * i, .08), .005)]), ['head']) for i in (-2, -1, 0, 1, 2)], claw, 0)
    G, D = [], []
    for row in range(6):  # five- and six-sided rods, thick, leaning back and outwards, some broken off flat
        x = .3 - row * .15; bone = 'chest' if row < 2 else 'root'; n = 5 if row % 2 else 4
        for j in range(n):
            a = (j - (n - 1) / 2) * .46 + .1 * sin(row * 3.1 + j); l = (.34 + .2 * abs(sin(row * 2.3 + j * 1.9))) * (1 - .22 * abs(a)); d = Vector((-.45 - .1 * sin(j * 2 + row), .85 * sin(a), .95 * cos(a))).normalized(); p = Vector((x, .27 * sin(a), .46 + .24 * cos(a))); w = .055 + .03 * abs(sin(row + j * 2.7)); m = p + d * l * .72
            for s, e, ra, rb in ((p - d * .06, m, w, w * .92), (m, p + d * l, w * .92, .004 if (row + j) % 4 else w * .7)):
                bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=ra, radius2=rb, depth=(e - s).length, location=(s + e) / 2); o = bpy.context.object; o.rotation_euler = (e - s).to_track_quat('Z', 'Y').to_euler(); bpy.context.view_layer.update(); (G if (row + j) % 3 else D).append((o, [bone]))
    r.add(G, gem, 0); r.add(D, deep, 0)
    for o, *_ in r.parts[-2:]: o.data.shade_flat()
    def walk(t):  # like something that carries a cupboard
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (.02 * sin(2 * p), .06 * g, .05 * g), 'chest': (.02, .03 * g, -.07 * g), 'neck': (-.1, 0, .1 * g), 'head': (-.12 + .07 * sin(2 * p), 0, .16 * g), 'tail': (0, 0, .25 * c), 'fU+': (.42 * g, 0, 0), 'fL+': (-.4 * max(0, c), 0, 0), 'fU-': (-.42 * g, 0, 0), 'fL-': (-.4 * max(0, -c), 0, 0), 'bU+': (-.38 * g, 0, 0), 'bL+': (-.35 * max(0, -c), 0, 0), 'bU-': (.38 * g, 0, 0), 'bL-': (-.35 * max(0, c), 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'neck': (-.2 + .06 * sin(p), 0, .1 * sin(p)), 'head': (-.25 + .12 * sin(2 * p), 0, .16 * sin(p)), 'tail': (.05, 0, .15 * sin(p))}  # scraping at the floor
    def lunge(t): e = sin(min(1, t) * pi); return {'root': (0, .16 * e, .12 * e), 'chest': (0, -.16 * e, -.1 * e), 'head': (-.2 * e, 0, .3 * e), 'tail': (0, 0, -.3 * e)}  # it shakes itself
    return r, dict(px=176, units=2.6, anims={'freeze': (4, 3, idle, 8), 'walk': (8, 9, walk, 8, 1.3), 'lunge': (4, 10, lunge, 8)}), {}

CAST.update(shardshedder=shardshedder)

def overgrown(fn, colours):  # one of the others, in other colours: what the Fungal Creep has got into
    global mat
    plain = mat; mat = lambda name, c1, c2, *rest, **k: plain('f' + name, *colours.get(name, (c1, c2)), *rest, **k)
    try: return fn()
    finally: mat = plain
def caps(r, spots, stem, cap, under):  # mushrooms: (x, y, z, height, width, bone), each leaning away from the middle
    def top(x, y, z, h): return (x + (x + .1) * h * .25, y * (1 + h * .9), z + h)
    r.add([(chain([((x, y, z - .03), w * .3), (top(x, y, z, h), w * .22)]), [b]) for x, y, z, h, w, b in spots], stem, .006, .002)
    r.add([(ball(top(x, y, z, h), w, (1, 1, .52)), [b]) for x, y, z, h, w, b in spots], cap, .007, .006, .04, 2)
    r.add([(ball(tuple(np.array(top(x, y, z, h)) - (0, 0, w * .22)), w * .82, (1, 1, .22)), [b]) for x, y, z, h, w, b in spots], under, 0)
def spores(): return mat('fstem', (.4, .33, .2), (.72, .6, .4), 14, .3), mat('fcap', (.5, .12, .02), (.98, .42, .08), 7, .4, .2), mat('funder', (.9, .5, .15), (1, .72, .3), 20, .2, 0, (.3, .12, .02))

def fungal_clicker():  # a Clicker Hunter that something has moved into: caps along its back, one great shelf where a face would be
    r, spec, extra = overgrown(clicker, {'shell': ((.07, .025, .05), (.34, .13, .16)), 'blade': ((.3, .16, .05), (.8, .5, .2)), 'joint': ((.05, .02, .03), (.2, .1, .1))}); stem, cap, under = spores()
    caps(r, [(.3, .06, .6, .12, .1, 'head'), (.36, -.09, .56, .08, .075, 'head'), (.16, .1, .64, .2, .12, 'root'), (.1, -.13, .62, .15, .1, 'root'), (-.02, .02, .64, .27, .15, 'root'), (-.13, -.16, .58, .14, .085, 'root'), (-.16, .15, .58, .18, .11, 'root'), (-.3, -.04, .56, .2, .12, 'tail'), (-.42, .08, .48, .13, .08, 'tail'), (-.46, -.09, .46, .1, .07, 'tail')], stem, cap, under)
    r.add([(chain([((.02, q * .2, .5), .02), ((.0, q * .3, .36), .012), ((.04, q * .31, .2), .003)]), ['root']) for q in (1, -1)] + [(chain([((-.2, q * .18, .48), .018), ((-.26, q * .25, .32), .01), ((-.22, q * .25, .2), .002)]), ['root']) for q in (1, -1)], under, 0)
    return r, spec, extra
def fungal_scout():  # the listening one, with a garden on its tail end, and puffballs at the tips of its feelers
    r, spec, extra = overgrown(scout, {'ashell': ((.08, .02, .07), (.38, .12, .3)), 'ajaw': ((.3, .16, .05), (.8, .5, .2)), 'ajoint': ((.05, .02, .04), (.24, .1, .16))}); stem, cap, under = spores()
    caps(r, [(-.26, .04, .7, .26, .13, 'tail'), (-.36, -.12, .66, .2, .11, 'tail'), (-.4, .13, .66, .17, .1, 'tail'), (-.52, .0, .62, .24, .12, 'tail'), (-.6, -.1, .56, .13, .075, 'tail'), (-.2, -.13, .64, .13, .08, 'tail'), (.36, .07, .72, .13, .085, 'head'), (.42, -.08, .7, .09, .065, 'head')], stem, cap, under)
    r.add([(ball((.98, q * .3, .8), .05), ['tip' + k]) for q, k in SIDES], under, 0); return r, spec, extra
def sondehound():  # a Hound the size of a pony, grown and not born: purple meat, shelves of fungus down its spine, a ruff of petals like the flower it came from
    r, spec, extra = overgrown(hound, {'flesh': ((.09, .02, .07), (.36, .12, .26)), 'hide': ((.3, .08, .02), (.8, .32, .08)), 'gum': ((.5, .2, .02), (1, .55, .12))}); stem, cap, under = spores(); vein = mat('fvein', (.7, .24, .03), (1, .5, .12), 16, .3, 0, (.4, .14, .02)); petal = mat('fpetal', (.6, .16, .03), (1, .5, .14), 5, .5, .3)
    ruff = []
    for ring, (x, l, n) in enumerate(((.42, .27, 9), (.34, .2, 7))):
        for i in range(n): a = pi * (-.18 + 1.36 * i / (n - 1)); c, s = cos(a), sin(a); ruff.append((chain([((x, c * .1, .69 + s * .1), .05), ((x - .06, c * (.1 + l * .55), .69 + s * (.1 + l * .55)), (.022, .075)), ((x - .16, c * (.1 + l), .69 + s * (.1 + l)), (.008, .03))]), ['neck']))
    r.add(ruff, petal, .01, .008, .04, 2)
    caps(r, [(.18, .04, .74, .16, .1, 'chest'), (.08, -.07, .73, .2, .12, 'chest'), (-.06, .06, .7, .17, .11, 'root'), (-.18, -.05, .71, .23, .13, 'root'), (-.32, .06, .71, .16, .1, 'hips'), (-.42, -.04, .69, .13, .08, 'hips')], stem, cap, under)
    r.add([(chain([((.3 - i * .1, q * .16, .7), .012), ((.26 - i * .1, q * .185, .56), .014), ((.31 - i * .1, q * .14, .45), .005)]), ['chest' if i < 2 else 'root' if i < 5 else 'hips']) for i in range(7) for q in (1, -1)], vein, 0)
    r.add([(ball((-1.0, 0, .5), .07, (1.2, 1, 1)), ['t2'])], vein, 0); r.add([(ball((.66, q * .085, .785), .02), ['head']) for q in (1, -1)], vein, 0)
    return r, dict(spec, px=176, units=2.5), extra
CAST.update(fungal_clicker=fungal_clicker, fungal_scout=fungal_scout, sondehound=sondehound)

def stonesiren():  # a statue that walks: a woman in a long pleated gown, all of it stone gone green, and five snakes where her head was
    skin = mat('stskin', (.13, .19, .14), (.42, .5, .4), 6, .5); cloth = mat('stcloth', (.09, .12, .1), (.34, .38, .32), 11, .8); scale = mat('stscale', (.06, .15, .06), (.3, .46, .18), 24, .7); glow = mat('stglow', (.5, .95, .4), (.8, 1., .6), 6, .1, 0, (.4, .85, .3))
    N, K = 10, 5; J = {'root': (None, (0, 0, .92), (0, 0, 1.)), 'spine': ('root', (0, 0, 1.), (.01, 0, 1.2)), 'chest': ('spine', (.01, 0, 1.2), (.02, 0, 1.42)), 'armU+': ('chest', (.01, .17, 1.38), (-.01, .24, 1.1)), 'armL+': ('armU+', (-.01, .24, 1.1), (.13, .25, .86)), 'hand+': ('armL+', (.13, .25, .86), (.22, .24, .72))}; J = sided(J)
    for i in range(N): a = i / N * 2 * pi; J[f'c{i}'] = ('root', (.11 * cos(a), .13 * sin(a), .92), (.24 * cos(a), .24 * sin(a), .08))
    way = [i / K * 2 * pi for i in range(K)]; S = []
    for i, a in enumerate(way):  # out of the neck, up, over and forward again, each its own way
        c, s = cos(a), sin(a); p = [(.02 + .03 * c, .03 * s, 1.44), (.02 + .1 * c, .1 * s, 1.62), (.02 + .13 * c, .13 * s, 1.82 + .05 * (i % 2)), (.02 + .27 * c, .27 * s, 1.93 + .05 * (i % 2)), (.02 + .43 * c, .43 * s, 1.86 + .05 * (i % 2))]; S.append(p)
        for j, n in enumerate('abc'): J[f's{i}{n}'] = ('chest' if not j else f's{i}{"abc"[j - 1]}', p[j], p[j + 1] if j < 2 else p[4])
    r = Rig(J); P = [(chain([((0, 0, .9), (.13, .15)), ((0, 0, 1.08), (.09, .115)), ((.02, 0, 1.27), (.115, .145)), ((.015, 0, 1.38), (.075, .14))]), ['root', 'spine', 'chest'])] + [(ball((.09, q * .062, 1.27), .062), ['chest']) for q in (1, -1)]
    for i in range(N * 2):
        a = i / N * pi; c, s = cos(a), sin(a); w = 1 if i % 2 else .9; P.append((chain([((.1 * c, .12 * s, .96), .045), ((.165 * c * w, .18 * s * w, .68), .044), ((.21 * c * w, .22 * s * w, .36), .044), ((.26 * c * w, .27 * s * w, .05), .05)]), [f'c{(i // 2) % N}', f'c{((i + 1) // 2) % N}']))  # pleats
    r.add(P, cloth, .012, .009, .03, 1)
    A = [(chain([((.02, 0, 1.36), (.06, .11)), ((.02, 0, 1.43), .058), ((.02, 0, 1.49), .07)]), ['chest'])]
    for q, k in SIDES:
        A.append((chain([((.01, q * .14, 1.39), .055), ((0, q * .2, 1.3), .046), ((-.01, q * .24, 1.1), .037), ((.07, q * .25, .97), .033), ((.13, q * .25, .87), .024), ((.16, q * .25, .82), .032)]), ['armU' + k, 'armL' + k, 'hand' + k]))
        for f in range(4): A.append((chain([((.17, q * (.225 + f * .017), .82), .012), ((.21, q * (.22 + f * .02), .75), .01), ((.22, q * (.22 + f * .02), .67), .005)]), ['hand' + k]))
    r.add(A, skin, .009, .006, .05, 2); H, G = [], []
    for i, (a, p) in enumerate(zip(way, S)):
        c, s = cos(a), sin(a); js = [f's{i}{n}' for n in 'abc']; H.append((chain([(p[0], .045), (p[1], .042), (p[2], .038), (p[3], .034), (p[4], .03)]), js)); e = p[4]
        H += [(ball((e[0] + .03 * c, e[1] + .03 * s, e[2] + .012), .05, (1.2, 1.2, .6)), js[2:]), (chain([(e, .04), ((e[0] + .1 * c, e[1] + .1 * s, e[2] + .014), .022)]), js[2:]), (chain([(e, .034), ((e[0] + .08 * c, e[1] + .08 * s, e[2] - .045), .014)]), js[2:])]
        G += [(ball((e[0] + .075 * c, e[1] + .075 * s, e[2] - .012), .024), js[2:])] + [(ball((e[0] + .045 * c - q * .038 * s, e[1] + .045 * s + q * .038 * c, e[2] + .032), .011), js[2:]) for q in (1, -1)]
    r.add(H, scale, .009, .004, .02, 1); r.add(G, glow, 0)
    def snakes(d, t, k, reach=0):  # each sways by itself. reach: all of them strike the way she faces
        for i, a in enumerate(way):
            for j, n in enumerate('abc'): w = k * sin((t + i * .37 - j * .18) * 2 * pi); u = .5 * reach; d[f's{i}{n}'] = (w * cos(a) + u * (1 if j < 2 else .5), -w * sin(a), .6 * w)
        return d
    def hem(d, t, k, back=0):
        for i in range(N): a = i / N * 2 * pi; w = .02 + k * sin((t + i * .3) * 2 * pi); d[f'c{i}'] = (w * cos(a) - back, w * sin(a), 0)
        return d
    def walk(t): p = t * 2 * pi; g = sin(p); return snakes(hem({'root': (-.03, .05 * g, .08 * g), 'spine': (-.02, -.04 * g, -.07 * g), 'armU+': (-.22 * g, .06, 0), 'armU-': (.22 * g, -.06, 0), 'armL+': (.12, 0, 0), 'armL-': (.12, 0, 0)}, t, .08, .05), t, .16)
    def still(t): return snakes(hem({'spine': (0, .04, 0), 'armU+': (.05, .05, 0), 'armU-': (.0, -.05, 0)}, 0, .02), t, .12)
    def wind(t): e = ease(t); return snakes(hem({'spine': (.08 * e, 0, 0), 'armU+': (.9 * e, .5 * e, 0), 'armU-': (.9 * e, -.5 * e, 0), 'armL+': (.5 * e, 0, 0), 'armL-': (.5 * e, 0, 0)}, 0, .02), t, .1, -.5 * e)
    def lunge(t): e = ease(min(1, t * 1.6)); return snakes(hem({'root': (-.08 * e, 0, 0), 'spine': (-.22 * e, 0, 0), 'chest': (-.12 * e, 0, 0), 'armU+': (1.25 * e, .3 * (1 - e), 0), 'armU-': (1.25 * e, -.3 * (1 - e), 0), 'armL+': (.25, 0, 0), 'armL-': (.25, 0, 0)}, t, .03, .1 * e), t, .06, -1.1 * e)
    return r, dict(px=192, units=2.7, anims={'freeze': (4, 2, still, 8), 'walk': (8, 7, walk, 8, 1.3), 'lunge': (5, 12, lunge, 8)}), {}

def hivemind():  # a starved grey thing on stilts of arms and legs, folded under a brain it has outgrown. The skull stopped growing, and the rest did not
    skin = mat('hskin', (.2, .21, .23), (.55, .56, .57), 7, .3, .2); brain = mat('hbrain', (.3, .1, .14), (.82, .52, .54), 9, .5, .3); vein = mat('hvein', (.16, .04, .12), (.4, .14, .3), 14, .3); void = mat('hvoid', (.01, .01, .012), (.04, .035, .04), 10, .1)
    r = Rig(sided({'root': (None, (-.08, 0, .98), (-.06, 0, 1.06)), 'spine': ('root', (-.06, 0, 1.06), (.02, 0, 1.3)), 'chest': ('spine', (.02, 0, 1.3), (.12, 0, 1.52)), 'neck': ('chest', (.13, 0, 1.54), (.24, 0, 1.64)), 'head': ('neck', (.24, 0, 1.64), (.34, 0, 1.95)), 'armU+': ('chest', (.08, .16, 1.5), (.02, .42, 1.12)), 'armL+': ('armU+', (.02, .42, 1.12), (.26, .4, .58)), 'hand+': ('armL+', (.26, .4, .58), (.36, .38, .2)),
        'legU+': ('root', (-.08, .09, .96), (.14, .2, .56)), 'legL+': ('legU+', (.14, .2, .56), (-.1, .19, .1)), 'foot+': ('legL+', (-.1, .19, .08), (.1, .2, .02))}))
    P = [(chain([((-.1, 0, .96), .085), ((-.05, 0, 1.12), .066), ((.03, 0, 1.32), (.1, .115)), ((.1, 0, 1.47), (.08, .13)), ((.17, 0, 1.58), .042), ((.25, 0, 1.68), .045)]), ['root', 'spine', 'chest', 'neck'])]
    P += [(ball((-.14 + i * .037, 0, 1.02 + i * .085), .024), ['spine', 'chest']) for i in range(7)]
    for q, k in SIDES:
        P += [(chain([((-.08, q * .08, .97), .06), ((.05, q * .15, .74), .036), ((.14, q * .2, .56), .038), ((.01, q * .2, .3), .024), ((-.1, q * .19, .09), .024), ((.0, q * .2, .035), .022), ((.12, q * .2, .015), .012)]), ['legU' + k, 'legL' + k, 'foot' + k]), (chain([((.07, q * .11, 1.5), .05), ((.05, q * .24, 1.38), .036), ((.02, q * .42, 1.12), .032), ((.15, q * .41, .84), .024), ((.26, q * .4, .58), .022), ((.29, q * .395, .5), .032)]), ['armU' + k, 'armL' + k, 'hand' + k])]
        for f in range(4): P.append((chain([((.29, q * (.365 + f * .02), .5), .012), ((.35 + .012 * f, q * (.34 + f * .035), .34), .01), ((.35, q * (.34 + f * .034), .15), .004)]), ['hand' + k]))
        for i in range(4): P.append((chain([((.0 + i * .035, q * .02, 1.2 + i * .075), .014), ((.09 + i * .03, q * .11, 1.19 + i * .07), .013), ((.13 + i * .02, q * .05, 1.2 + i * .06), .008)]), ['chest']))
    P += [(ball((.34, 0, 1.68), .1, (1.05, .85, .95)), ['head']), (ball((.4, 0, 1.6), .055, (1, .8, .9)), ['head']), (chain([((.27, 0, 1.74), (.09, .1)), ((.29, 0, 1.82), (.13, .15))]), ['head'])]; r.add(P, skin, .01, .004, .05, 3)
    r.add([(chain([((.445, -.03, 1.595), .008), ((.455, 0, 1.59), .009), ((.445, .03, 1.595), .008)]), ['head'])] + [(chain([((.42, q * .035, 1.7), .02), ((.41, q * .065, 1.715), .012)]), ['head']) for q in (1, -1)], void, 0)  # sealed slits where eyes were
    c0 = Vector((.24, 0, 2.02)); R = Vector((.29, .25, .22)); B = [(ball(tuple(c0 + Vector((0, q * .085, 0))), .2, (1.28, .74, .96)), ['head']) for q in (1, -1)]; seed = 7
    def rnd():
        nonlocal seed; seed = (seed * 16807) % 2147483647; return seed / 2147483647
    for i in range(46):  # folds: short worms that lie over the two halves
        q = 1 if i % 2 else -1; u, v = rnd() * 2 * pi, rnd() * 1.75; pts = []
        for j in range(5):
            u += (rnd() - .5) * .95; v = max(.12, min(2.05, v + (rnd() - .5) * .6)); d = Vector((sin(v) * cos(u) * R.x, q * (.022 + abs(sin(v) * sin(u)) * (R.y - .02)), cos(v) * R.z)); pts.append((tuple(c0 + d * 1.0), .031))
        B.append((chain(pts), ['head']))
    r.add(B, brain, .009, .003, .03, 1)
    r.add([(chain([((.2 + .1 * i, q * (.2 + .01 * i), 1.9 - .04 * i), .014), ((.2 + .06 * i, q * .16, 1.78 - .03 * i), .012), ((.22 + .03 * i, q * .07, 1.64 - .03 * i), .008)]), ['head']) for q in (1, -1) for i in range(3)] + [(chain([((-.02, .0, 1.98), .022), ((-.06, .02 * q, 1.75), .017), ((.0, .04 * q, 1.52), .01)]), ['head', 'chest']) for q in (1, -1)], vein, .008, .001)
    def walk(t):  # long, careful, testing the floor with its fingers
        p = t * 2 * pi; g, c = sin(p), cos(p); return {'root': (-.05, .06 * g, .1 * g), 'spine': (-.12, 0, -.08 * g), 'neck': (.05, 0, 0), 'head': (.1 + .03 * sin(2 * p), -.07 * g, .1 * g), 'legU+': (.5 * g, 0, 0), 'legL+': (-.65 * max(0, c), 0, 0), 'foot+': (-.2 * g, 0, 0), 'legU-': (-.5 * g, 0, 0), 'legL-': (-.65 * max(0, -c), 0, 0), 'foot-': (.2 * g, 0, 0), 'armU+': (.15 - .35 * g, .05, 0), 'armU-': (.15 + .35 * g, -.05, 0), 'armL+': (.25 + .15 * c, 0, 0), 'armL-': (.25 - .15 * c, 0, 0), 'hand+': (.2 * c, 0, 0), 'hand-': (-.2 * c, 0, 0)}
    def idle(t): p = t / (4 / 6) * 2 * pi; return {'spine': (-.05 + .03 * sin(p), 0, 0), 'head': (.12, .1 * sin(p), .16 * sin(p)), 'armU+': (.2, .15, 0), 'armU-': (.2, -.15, 0), 'armL+': (.5 + .1 * sin(p), 0, 0), 'armL-': (.5 - .1 * sin(p), 0, 0), 'hand+': (.25 * sin(p + 1), 0, 0), 'hand-': (.25 * sin(p + 2), 0, 0)}
    def wind(t): e = ease(t); q = .06 * sin(t * 19) * e; return {'spine': (.1 * e, 0, 0), 'chest': (.08 * e, 0, 0), 'head': (.12 - .3 * e, q, q), 'armU+': (.2 + 1.5 * e, .15 + .55 * e, 0), 'armU-': (.2 + 1.5 * e, -.15 - .55 * e, 0), 'armL+': (.5 + .6 * e, 0, 0), 'armL-': (.5 + .6 * e, 0, 0), 'hand+': (.5 * e + q * 3, 0, 0), 'hand-': (.5 * e - q * 3, 0, 0)}  # both hands out to somebody else's mind
    def lunge(t): e = ease(min(1, t * 1.6)); b = snap(t); return {'root': (-.15 * e, 0, 0), 'spine': (-.3 * e, 0, 0), 'chest': (-.15 * e, 0, 0), 'head': (.35 * e, .2 * b, 0), 'legU+': (.5 * e, 0, 0), 'legL+': (-.3 * e, 0, 0), 'legU-': (-.45 * e, 0, 0), 'armU+': (1.5 * e, .3 * (1 - e), 0), 'armU-': (1.35 * e, -.3 * (1 - e), 0), 'armL+': (.4 * e, 0, 0), 'armL-': (.5 * e, 0, 0), 'hand+': (.6 * b, 0, 0), 'hand-': (.6 * b, 0, 0)}
    return r, dict(px=208, units=3., anims={'freeze': (4, 3, idle, 8), 'walk': (8, 8, walk, 8, 2.), 'wind': (4, 5, wind, 8), 'lunge': (5, 12, lunge, 8)}), {}

CAST.update(stonesiren=stonesiren, hivemind=hivemind)
