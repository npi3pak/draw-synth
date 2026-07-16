export const C3_MIDI = 48

export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const isSharp = (midi: number): boolean => NOTE_NAMES[midi % 12].includes('#')

export const noteLabel = (midi: number): string => {
    const octave = Math.floor(midi / 12) - 1
    return `${NOTE_NAMES[midi % 12]}${octave}`
}

export const KEY_TO_SEMITONE: Record<string, number> = {
    a: 0,
    w: 1,
    s: 2,
    e: 3,
    d: 4,
    f: 5,
    t: 6,
    g: 7,
    y: 8,
    h: 9,
    u: 10,
    j: 11,
    k: 12,
    o: 13,
    l: 14,
    p: 15,
}
