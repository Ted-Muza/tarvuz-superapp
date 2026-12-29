"""The sounds of Tarvuz Pro, each easy to tell from the others by ear. Run from client/: python scripts/make-sounds.py
A struck wooden bar (a marimba) — loud and clear in traffic, not a siren. Plain Python, nothing to install."""
import math, struct, wave
RATE = 32000
N = {'C4': 261.6, 'D4': 293.7, 'F4': 349.2, 'A4': 440, 'C5': 523.3, 'D5': 587.3, 'E5': 659.3, 'F5': 698.5, 'G5': 784, 'A5': 880, 'B5': 987.8, 'C6': 1046.5, 'D6': 1174.7, 'E6': 1318.5, 'G6': 1568, 'A6': 1760}
def strike(buf, at, note, length, loud=1.0):
    f = N[note]; start = int(at * RATE)
    for i in range(int(length * RATE)):
        if start + i >= len(buf): break
        t = i / RATE; hit = min(1, t / .004)
        buf[start + i] += loud * hit * (math.sin(2*math.pi*f*t) * math.exp(-5.5*t/length) + .45*math.sin(2*math.pi*2*f*t) * math.exp(-8*t/length) + .28*math.sin(2*math.pi*4*f*t) * math.exp(-16*t/length))
def save(path, seconds, notes):
    buf = [0.0] * int(seconds * RATE)
    for at, note, length, *loud in notes: strike(buf, at, note, length, *(loud or [1.0]))
    top = max(abs(v) for v in buf); out = [int(30500 * math.tanh(1.5*v/top) / math.tanh(1.5)) for v in buf]
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(struct.pack('<%dh' % len(out), *out))
RAW = 'modules/offer-alert/android/src/main/res/raw/'
def twice(notes, step): return notes + [(a + step, *r) for a, *r in notes]
# a delivery for him alone: a run upwards, twice, a breath — repeated until he answers
save(RAW + 'tz_order.wav', 2.8, twice([(0, 'G5', .5), (.14, 'B5', .5), (.28, 'D6', .5), (.42, 'G6', .8)], 1.0))
# a passenger: a galop on two notes, another rhythm altogether
save(RAW + 'tz_taxi.wav', 2.8, twice([(0, 'A5', .3), (.16, 'A5', .3), (.32, 'E6', .6), (.62, 'C6', .3), (.78, 'E6', .7)], 1.25))
# an order free for everybody: two light notes, once
save(RAW + 'tz_free.wav', 1.1, [(0, 'D6', .5, .8), (.18, 'A6', .8, .8)])
# the dispatcher has given him an order: a full chord upwards, twice
save(RAW + 'tz_given.wav', 2.4, twice([(0, 'C5', .7), (.12, 'E5', .7), (.24, 'G5', .7), (.36, 'C6', 1.0)], 1.1))
# cancelled: three low notes down, once
save('assets/order_cancelled.wav', 1.5, [(0, 'A4', .5), (.24, 'F4', .5), (.48, 'D4', 1.0)])
# the address has been changed: two equal knocks and one up
save('assets/order_changed.wav', 1.2, [(0, 'D5', .35), (.2, 'D5', .35), (.42, 'F5', .7)])
for name in ('order_cancelled', 'order_changed'):  # and beside the others, to be listened to in the profile
    open(RAW + 'tz_' + name.split('_')[1] + '.wav', 'wb').write(open(f'assets/{name}.wav', 'rb').read())
