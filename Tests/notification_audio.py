import array, math, sys, wave
from pathlib import Path
root=Path(sys.argv[1])
for sound in ('soft','bell','double','drop'):
    levels=[]
    for volume in range(5,101,5):
        with wave.open(str(root/f'WorkSpace-v1-{sound}-{volume:03d}.wav')) as wav:
            assert wav.getnchannels()==1 and wav.getsampwidth()==2
            assert 0 < wav.getnframes()/wav.getframerate()<2
            samples=array.array('h',wav.readframes(wav.getnframes()))
        assert max(abs(s) for s in samples)<32767
        levels.append(math.sqrt(sum(s*s for s in samples)/len(samples)))
    assert all(a<b for a,b in zip(levels,levels[1:]))
    assert abs(levels[9]/levels[-1]-.25)<.001
print('PASS: PCM format, short duration, no clipping, strictly increasing loudness, 50% gain attenuation')
