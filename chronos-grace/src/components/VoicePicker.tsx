import { setVoiceGender, useVoiceGender } from "../lib/voice";

/** Female / male narration voice: the ASTARiNUS voice for blessings and the KJV. */
export function VoicePicker() {
  const g = useVoiceGender();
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
    </div>
  );
}
