#!/usr/bin/env python3
"""Small, original PCM tones. Pre-attenuation also works for scheduled alerts."""
import math, struct, sys, wave
from pathlib import Path
root = Path(sys.argv[1]); root.mkdir(parents=True, exist_ok=True)
rate = 22050
notes = {
    'soft': [(0, 660, .48, .6), (0, 990, .32, .15)],
    'bell': [(0, 880, .7, .5), (0, 1760, .4, .18), (0, 2376, .22, .08)],
    'double': [(0, 659.25, .32, .5), (.23, 880, .48, .5)],
    'drop': [(0, 1174.66, .26, .55), (.09, 783.99, .38, .25)],
}
for name, parts in notes.items():
    frames = math.ceil((max(start+duration for start, _, duration, _ in parts)+.03)*rate)
    samples=[]
    for i in range(frames):
        t=i/rate; value=0
        for start, hz, duration, amplitude in parts:
            local=t-start
            if 0 <= local < duration:
                envelope=min(1,local/.008)*math.exp(-5*local/duration)*min(1,(duration-local)/.025)
                value+=amplitude*envelope*math.sin(2*math.pi*hz*local)
        samples.append(value)
    for volume in range(5,101,5):
        gain=(volume/100)**2
        pcm=b''.join(struct.pack('<h',round(max(-1,min(1,s))*gain*32767)) for s in samples)
        with wave.open(str(root/f'WorkSpace-v1-{name}-{volume:03d}.wav'),'wb') as out:
            out.setparams((1,2,rate,0,'NONE','not compressed'));out.writeframes(pcm)
