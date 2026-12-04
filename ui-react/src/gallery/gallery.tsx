import { useEffect, useState } from "react";
import { applyTheme } from "../design/apply-theme";
import { glassAccent, glassColor, paperColor, type ThemeName } from "../design/tokens";
import { REACT_ISLAND_ID } from "../island/mount";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { Modal } from "../components/modal";
import { Sidebar } from "../components/sidebar";
import { Table } from "../components/table";
import { Tabs } from "../components/tabs";
import { Tag, type TagTone } from "../components/tag";
import { TextField } from "../components/text-field";
import { Toast } from "../components/toast";

const sections = ["Сегодня", "Карточка", "Настройки"] as const;
const filters = ["Все", "В работе", "Архив"] as const;
const samples: { name: string; state: string; tone: TagTone; filter: (typeof filters)[number] }[] = [
  { name: "Карточка", state: "В работе", tone: "work", filter: "В работе" },
  { name: "Документы", state: "Сбор документов", tone: "docs", filter: "В работе" },
  { name: "История", state: "Отказ", tone: "ref", filter: "Архив" },
];

export function Gallery() {
  const [theme, setTheme] = useState<ThemeName>("glass");
  const [accent, setAccent] = useState<keyof typeof glassAccent>("graphite");
  const [section, setSection] = useState<string>(sections[0]);
  const [filter, setFilter] = useState<(typeof filters)[number]>("Все");
  const [sheet, setSheet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const island = document.getElementById(REACT_ISLAND_ID);
    if (!island) return;
    applyTheme(island, theme);
    if (theme === "glass") {
      for (const [name, value] of Object.entries(glassAccent[accent])) island.style.setProperty(name, value);
    }
  }, [theme, accent]);

  const rows = samples.filter((row) => filter === "Все" || row.filter === filter).map(({ name, state }) => ({ name, state }));
  const swatches = theme === "glass" ? glassColor : paperColor;

  return (
    <div className="ws-gallery">
      <h3>Дизайн-система</h3>
      <p className="ws-note">Образцы компонентов. Рабочие экраны от этой галереи не зависят.</p>
      <Tabs label="Тема галереи" items={["Стекло", "Стол"]} current={theme === "glass" ? "Стекло" : "Стол"} onSelect={(item) => setTheme(item === "Стол" ? "paper" : "glass")} />
      <div className="ws-swatches">
        {Object.entries(swatches).map(([name, value]) => (
          <span key={name} className="ws-swatch" style={{ background: value }} title={`${name} ${value}`}>{name}</span>
        ))}
      </div>
      {theme === "glass" ? (
        <Tabs label="Акцент стекла" items={Object.keys(glassAccent)} current={accent} onSelect={(item) => setAccent(item as keyof typeof glassAccent)} />
      ) : null}
      <div className="ws-layout">
        <Sidebar items={sections} current={section} onSelect={setSection} />
        <div className="ws-main">
          <Card title={section}>
            <Tabs label="Фильтр примера" items={filters} current={filter} onSelect={(item) => setFilter(item as (typeof filters)[number])} />
            <p className="ws-tags">
              <Tag tone="work">В работе</Tag>
              <Tag tone="docs">Сбор документов</Tag>
              <Tag tone="hired">Вышел на смену</Tag>
            </p>
            <Table rows={rows} />
            <TextField label="Поиск" />
            <p className="ws-actions">
              <Button onClick={() => setSheet(true)}>Открыть лист</Button>
              <Button tone="quiet" onClick={() => setNotice("Пример сообщения. В базу ничего не записано.")}>Показать сообщение</Button>
            </p>
            <Modal open={sheet} title="Лист" onClose={() => setSheet(false)}>Это образец листа. Он не подтверждает установку и не меняет данные.</Modal>
            <Toast text={notice} />
          </Card>
        </div>
      </div>
    </div>
  );
}
