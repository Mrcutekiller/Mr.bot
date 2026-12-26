import { createRoot } from "react-dom/client";

import { Mascot } from "./Mascot";
import { MASCOT_POSES, type BotMascotMood } from "./mascot-poses";

const moods = Object.keys(MASCOT_POSES) as BotMascotMood[];

function Preview() {
  return (
    <div style={{ background: "#0b0d10", minHeight: "100vh", padding: 24, display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16 }}>
      {moods.map((mood) => (
        <div key={mood} style={{ background: "#12161b", borderRadius: 14, padding: 12, textAlign: "center" }}>
          <Mascot mood={mood} size={150} />
          <div style={{ color: "#3ecf8e", font: "600 12px system-ui", marginTop: 6 }}>{mood}</div>
        </div>
      ))}
      {moods.map((mood) => (
        <div key={`light-${mood}`} style={{ background: "#f5f6f4", borderRadius: 14, padding: 12, textAlign: "center" }}>
          <Mascot mood={mood} size={110} />
          <div style={{ color: "#1d6f4f", font: "600 12px system-ui", marginTop: 6 }}>{mood}</div>
        </div>
      ))}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Preview />);
