import { Printer } from "lucide-react";

const TIPS = [
  "Send the downloaded 2048 px PNG to the printer. It prints sharply up to about 60–70 cm wide; for bigger boards ask the printer to scale with “nearest neighbour” (no smoothing).",
  "Minimum size ≈ scan distance ÷ 10. Scanned from 3 m away, the code should be at least 30 cm wide.",
  "Keep the white border around the code. Black on white only: no inverted colours and no logo over the code.",
  "Add a call to action and the readable link under the code, e.g. “Scan me · /go/your-slug”.",
  "Outdoors, use a matte / anti-glare finish and avoid shiny laminate.",
  "Test-scan the printed proof with both iPhone and Android before the final print.",
];

export default function QrPrintGuide() {
  return (
    <div className="bg-dashboardBarBackground rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Printer size={22} />
        <p className="text-2xl font-medium">Outdoor print guide</p>
      </div>
      <ul className="list-disc pl-6 space-y-2 text-dashboardTextBlack">
        {TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}
