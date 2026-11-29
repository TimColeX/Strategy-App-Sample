import { setVoiceGender, useDeviceVoiceName, useVoiceGender } from "../lib/voice";

/** Female / male narration voice, used for blessings and Bible listening. */
export function VoicePicker() {
  const g = useVoiceGender();
  const { name, matches } = useDeviceVoiceName();
  return (
    <div>
      <span className="label">Narration voice</span>
      <div className="grid grid-cols-2 gap-2">
        {(["female", "male"] as const).map((v) => (
          <button key={v} onClick={() => setVoiceGender(v)} aria-pressed={g === v} className={`chip justify-center py-2 capitalize ${g === v ? "chip-on" : ""}`}>
            {v}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {name
          ? matches
            ? `Uses your phone's voice “${name}”, free and works offline.`
            : `Your phone doesn't seem to have a ${g} English voice installed, so “${name}” will be used. You can add voices in your phone's accessibility settings.`
          : "Uses your phone's built-in voice, free and works offline."}
      </p>
    </div>
  );
}
