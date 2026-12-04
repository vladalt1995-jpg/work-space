import { useDesignSystem } from "../theme/DesignSystemProvider";
import type { DesignSystemId } from "../theme/types";

const OPTIONS: Array<{ id: DesignSystemId; title: string; text: string }> = [
  {
    id: "classic",
    title: "Классический интерфейс",
    text: "Текущий стол Work Space. Уже перенесённые экраны остаются на месте.",
  },
  {
    id: "stripe",
    title: "Новый интерфейс",
    text: "Спокойная система в духе Stripe Dashboard. Включается по экранам, без перезагрузки.",
  },
];

export function DesignSystemSwitcher() {
  const { design, setDesign } = useDesignSystem();

  return (
    <fieldset className="ws-switcher">
      <legend>Интерфейс</legend>
      {OPTIONS.map((option) => (
        <label key={option.id}>
          <input
            type="radio"
            name="design-system"
            value={option.id}
            checked={design === option.id}
            onChange={() => setDesign(option.id)}
          />
          <span>
            <strong>{option.title}</strong>
            <span>{option.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
