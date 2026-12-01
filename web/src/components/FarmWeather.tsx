import { useEffect, useState } from 'react';
import { CloudSun } from 'lucide-react';

type Briefing = {
  weather: { region: string; time: string; condition: string; temperature: number; humidity: number; precipitation: number };
  briefing: string | null;
};

// One request per document entry, including direct links and a full browser reload.
let entryRequest: Promise<Briefing> | undefined;
function loadWeather() {
  return entryRequest ??= fetch('/api/v1/weather/briefing', { method: 'POST', cache: 'no-store' }).then(async response => {
    if (!response.ok) throw new Error('天气暂不可用');
    return await response.json() as Briefing;
  });
}

export default function FarmWeather() {
  const [result, setResult] = useState<Briefing>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadWeather().then(data => { if (active) setResult(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    entryRequest = undefined;
    setResult(undefined);
    setFailed(false);
    setAttempt(value => value + 1);
  }
  if (!result) return <span className="farm-weather-status"><CloudSun size={16} />
    {failed ? <>杭州天气暂不可用 <button onClick={retry}>重试</button></> : '正在获取杭州天气…'}
  </span>;
  const { weather, briefing } = result;
  return <details className="farm-weather">
    <summary><CloudSun size={16} />杭州 · {weather.condition}　{weather.temperature}℃</summary>
    <section>
      <strong>{weather.region} · {weather.condition}</strong>
      <p>{weather.temperature}℃　相对湿度 {weather.humidity}%　降水 {weather.precipitation} mm</p>
      <small>{weather.time.replace('T', ' ')} 北京时间 · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>
      <p className="farm-weather-advice">{briefing ? <><b>DeepSeek 巡田建议</b>{briefing}</> : <>DeepSeek 天气解读暂不可用　<button onClick={retry}>重试</button></>}</p>
    </section>
  </details>;
}
