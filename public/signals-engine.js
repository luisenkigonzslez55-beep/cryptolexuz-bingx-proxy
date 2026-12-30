/* CRYPTOLEXUZ — signals-engine.js V2
   Análisis de velas cerradas para señales informativas de 5m y 15m.
*/
'use strict';

(() => {
  const VERSION = '2.1.0';
  if (window.CryptolexuzSignalsEngine?.version === VERSION) return;

  const TF = Object.freeze({
    '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800,
    '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600,
    '8h': 28800, '12h': 43200, '1d': 86400, '3d': 259200,
    '1w': 604800, '1M': 2592000
  });

  const CONFIG = Object.freeze({
    minClosedCandles: 60,
    minADX: 25,
    minContextADX: 20,
    minVolRatio: 1.35,
    minScore: 80,
    rrTP1: 1.5,
    rrTP2: 2.5,
    slAtrMult: 1.15
  });

  const WEIGHTS = Object.freeze({
    alignment: 25,
    trend1h: 12,
    adx: 15,
    volume: 12,
    ao: 12,
    rsi: 10,
    breakout: 8,
    timing1m: 6
  });

  const REQUIRED = Object.freeze([
    'alignment', 'trend1h', 'adx', 'volume', 'breakout', 'atr'
  ]);

  const LABELS = Object.freeze({
    alignment: 'Alineación entre 5m y 15m',
    trend1h: 'Tendencia de 1h',
    adx: 'Fuerza ADX',
    volume: 'Volumen relativo',
    ao: 'Confirmación del AO',
    rsi: 'Rango del RSI',
    breakout: 'Ruptura al cierre',
    timing1m: 'Confirmación de 1m',
    atr: 'ATR válido'
  });

  const valid = Number.isFinite;
  const now = () => Math.floor(Date.now() / 1000);

  function candleEnd(time, tf) {
    if (tf !== '1M') return time + TF[tf];

    const start = new Date(time * 1000);
    return Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) / 1000;
  }

  function closedCandles(input, tf, asOf = now()) {
    if (!Array.isArray(input) || !Object.hasOwn(TF, tf) || !valid(asOf)) {
      return [];
    }

    const byTime = new Map();

    for (const item of input) {
      if (!item) continue;
      const fields = ['time', 'open', 'high', 'low', 'close', 'volume'];
      if (fields.some(key => (
        typeof item[key] !== 'number' &&
        (typeof item[key] !== 'string' || item[key].trim() === '')
      ))) continue;

      const candle = Object.fromEntries(fields.map(key => [key, Number(item[key])]));
      const { time, open, high, low, close, volume } = candle;

      if (!Object.values(candle).every(valid) || time <= 0 || low <= 0 ||
          volume < 0 || high < Math.max(open, close, low) ||
          low > Math.min(open, close) || candleEnd(time, tf) > asOf - 2) {
        continue;
      }

      byTime.set(time, candle);
    }

    return [...byTime.values()].sort((a, b) => a.time - b.time);
  }

  function sma(values, period) {
    const out = Array(values.length).fill(null);
    let sum = 0;

    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }

    return out;
  }

  function ema(values, period) {
    const out = Array(values.length).fill(null);
    if (values.length < period) return out;

    let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    out[period - 1] = average;

    for (let i = period; i < values.length; i++) {
      average += (values[i] - average) * 2 / (period + 1);
      out[i] = average;
    }

    return out;
  }

  function rsi(values, period = 14) {
    const out = Array(values.length).fill(null);
    if (values.length <= period) return out;

    let gain = 0;
    let loss = 0;

    for (let i = 1; i <= period; i++) {
      const change = values[i] - values[i - 1];
      gain += Math.max(0, change);
      loss += Math.max(0, -change);
    }

    gain /= period;
    loss /= period;

    const value = () => {
      if (!loss) return gain ? 100 : 50;
      return 100 - 100 / (1 + gain / loss);
    };

    out[period] = value();

    for (let i = period + 1; i < values.length; i++) {
      const change = values[i] - values[i - 1];
      gain = (gain * (period - 1) + Math.max(0, change)) / period;
      loss = (loss * (period - 1) + Math.max(0, -change)) / period;
      out[i] = value();
    }

    return out;
  }

  function trueRange(current, previous) {
    return Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close)
    );
  }

  function adx(candles, period = 14) {
    const size = candles.length;
    const values = Array(size).fill(null);
    const plus = Array(size).fill(null);
    const minus = Array(size).fill(null);
    if (size < 2 * period) return { adx: values, plus, minus };

    const ranges = [];
    const upward = [];
    const downward = [];
    const dx = [];

    for (let i = 1; i < size; i++) {
      const highMove = candles[i].high - candles[i - 1].high;
      const lowMove = candles[i - 1].low - candles[i].low;
      ranges[i] = trueRange(candles[i], candles[i - 1]);
      upward[i] = highMove > lowMove && highMove > 0 ? highMove : 0;
      downward[i] = lowMove > highMove && lowMove > 0 ? lowMove : 0;
    }

    let range = 0;
    let up = 0;
    let down = 0;

    for (let i = 1; i <= period; i++) {
      range += ranges[i];
      up += upward[i];
      down += downward[i];
    }

    for (let i = period; i < size; i++) {
      if (i > period) {
        range += ranges[i] - range / period;
        up += upward[i] - up / period;
        down += downward[i] - down / period;
      }

      plus[i] = range > 0 ? 100 * up / range : 0;
      minus[i] = range > 0 ? 100 * down / range : 0;
      const total = plus[i] + minus[i];
      dx[i] = total > 0 ? 100 * Math.abs(plus[i] - minus[i]) / total : 0;
    }

    values[2 * period - 1] = dx.slice(period, 2 * period)
      .reduce((sum, value) => sum + value, 0) / period;

    for (let i = 2 * period; i < size; i++) {
      values[i] = (values[i - 1] * (period - 1) + dx[i]) / period;
    }

    return { adx: values, plus, minus };
  }

  function atr(candles, period = 14) {
    if (candles.length <= period) return null;

    let average = 0;
    for (let i = 1; i <= period; i++) {
      average += trueRange(candles[i], candles[i - 1]);
    }
    average /= period;

    for (let i = period + 1; i < candles.length; i++) {
      average = (
        average * (period - 1) + trueRange(candles[i], candles[i - 1])
      ) / period;
    }

    return valid(average) && average > 0 ? average : null;
  }

  function ao(candles) {
    const mid = candles.map(candle => (candle.high + candle.low) / 2);
    const fast = sma(mid, 5);
    const slow = sma(mid, 34);

    return mid.map((_, i) => (
      valid(fast[i]) && valid(slow[i]) ? fast[i] - slow[i] : null
    ));
  }

  function analyzeClosedCandles(candles, tf) {
    if (candles.length < CONFIG.minClosedCandles) return null;

    const closes = candles.map(candle => candle.close);
    const last = candles.at(-1);
    const fast = ema(closes, 21).at(-1);
    const slow = sma(closes, 55).at(-1);
    const relativeStrength = rsi(closes).at(-1);
    const directional = adx(candles);
    const strength = directional.adx.at(-1);
    const plus = directional.plus.at(-1);
    const minus = directional.minus.at(-1);
    const oscillator = ao(candles);
    const currentAO = oscillator.at(-1);
    const previousAO = oscillator.at(-2);
    const hasAO = valid(currentAO) && valid(previousAO);
    const range = atr(candles);
    const prior = candles.slice(-7, -1);
    const averageVolume = candles.slice(-21, -1)
      .reduce((sum, candle) => sum + candle.volume, 0) / 20;

    if (![fast, slow, relativeStrength, strength, plus, minus].every(valid)) return null;

    return {
      tf,
      time: last.time,
      close: last.close,
      ema21: fast,
      ma55: slow,
      rsi: relativeStrength,
      adx: strength,
      plusDI: plus,
      minusDI: minus,
      atr: range,
      bullPts: [last.close > fast, fast > slow, relativeStrength >= 52, plus > minus]
        .filter(Boolean).length,
      bearPts: [last.close < fast, fast < slow, relativeStrength <= 48, minus > plus]
        .filter(Boolean).length,
      volRatio: averageVolume > 0 ? last.volume / averageVolume : 0,
      aoBull: hasAO && currentAO > 0 && currentAO > previousAO,
      aoBear: hasAO && currentAO < 0 && currentAO < previousAO,
      breakoutLong: last.close > Math.max(...prior.map(candle => candle.high)),
      breakoutShort: last.close < Math.min(...prior.map(candle => candle.low))
    };
  }

  function analyzeTimeframe(input, tf, asOf = now()) {
    return analyzeClosedCandles(closedCandles(input, tf, asOf), tf);
  }

  function evaluateSignal({ symbol = 'BTC-USDT', candlesByTf = {}, asOf = now(),
    triggerTf = '5m' } = {}) {
    const result = {
      version: VERSION,
      symbol,
      tf: triggerTf,
      direction: 'NEUTRAL',
      state: 'SIN ENTRADA',
      ready: false,
      score: 0,
      entryPrice: null,
      stopLoss: null,
      tp1: null,
      tp2: null,
      closedTime: null,
      confirmations: {},
      metrics: {},
      dataByTf: {},
      reasons: [],
      summary: '',
      estimatedProbability: null,
      execution: false
    };

    if (triggerTf !== '5m' && triggerTf !== '15m') {
      result.summary = 'Temporalidad de señal no admitida. Usa 5m o 15m.';
      result.reasons.push(result.summary);
      return result;
    }

    const triggerCandle = closedCandles(candlesByTf?.[triggerTf], triggerTf, asOf).at(-1);
    const decisionTime = triggerCandle ? Math.min(asOf, candleEnd(triggerCandle.time, triggerTf) + 2) : asOf;
    for (const tf of ['1h', '15m', '5m', '1m']) {
      const candles = closedCandles(candlesByTf?.[tf], tf, decisionTime);
      const expected = Math.floor((decisionTime - 2) / TF[tf]) * TF[tf] - TF[tf];
      const fresh = candles.at(-1)?.time === expected;
      const metrics = fresh ? analyzeClosedCandles(candles, tf) : null;
      result.metrics[tf] = metrics;
      result.dataByTf[tf] = {
        closedCandles: candles.length,
        lastCandleTime: candles.at(-1)?.time ?? null,
        available: Boolean(metrics)
      };

      if (!metrics) {
        result.reasons.push(
          candles.length < CONFIG.minClosedCandles
            ? `${tf}: ${candles.length}/${CONFIG.minClosedCandles} velas cerradas válidas.`
            : !fresh ? `${tf}: falta el cierre correspondiente a la señal.` : `${tf}: indicadores no disponibles.`
        );
      }
    }

    const hour = result.metrics['1h'];
    const fifteen = result.metrics['15m'];
    const five = result.metrics['5m'];
    const minute = result.metrics['1m'];
    const trigger = result.metrics[triggerTf];
    const context = result.metrics[triggerTf === '5m' ? '15m' : '5m'];

    if (!five || !fifteen) {
      result.summary = `Datos insuficientes para evaluar ${triggerTf}.`;
      return result;
    }

    result.closedTime = trigger.time;

    const bullish = [five, fifteen].every(m => m.bullPts >= 3 && m.bullPts > m.bearPts);
    const bearish = [five, fifteen].every(m => m.bearPts >= 3 && m.bearPts > m.bullPts);
    if (!bullish && !bearish) {
      result.confirmations.alignment = false;
      result.summary = 'Sin alineación entre 5m y 15m.';
      result.reasons.push(result.summary);
      return result;
    }

    result.direction = bullish ? 'LONG' : 'SHORT';
    const points = bullish ? 'bullPts' : 'bearPts';
    const oscillator = bullish ? 'aoBull' : 'aoBear';

    const confirmations = {
      alignment: true,
      trend1h: Boolean(hour && hour[points] >= 3),
      adx: trigger.adx >= CONFIG.minADX && context.adx >= CONFIG.minContextADX,
      volume: trigger.volRatio >= CONFIG.minVolRatio,
      ao: Boolean(trigger[oscillator] && minute?.[oscillator]),
      rsi: bullish
        ? trigger.rsi >= 52 && trigger.rsi <= 70
        : trigger.rsi >= 30 && trigger.rsi <= 48,
      breakout: bullish ? trigger.breakoutLong : trigger.breakoutShort,
      timing1m: Boolean(minute && minute[points] >= 2),
      atr: valid(trigger.atr) && trigger.atr > 0
    };

    result.confirmations = confirmations;
    result.score = Object.entries(WEIGHTS)
      .reduce((score, [key, weight]) => score + (confirmations[key] ? weight : 0), 0);

    for (const [key, confirmed] of Object.entries(confirmations)) {
      if (!confirmed) result.reasons.push(`${LABELS[key]}: pendiente.`);
    }

    if (result.score < CONFIG.minScore) {
      result.reasons.push(`Puntaje ${result.score}/${CONFIG.minScore} requerido.`);
    }

    if (result.score < CONFIG.minScore || REQUIRED.some(key => !confirmations[key])) {
      result.state = result.score >= 70 ? 'EN OBSERVACIÓN' : 'SIN ENTRADA';
      result.summary = 'Condiciones pendientes: ' + result.reasons.join(' ');
      return result;
    }

    const entry = trigger.close;
    const risk = trigger.atr * CONFIG.slAtrMult;
    const sign = bullish ? 1 : -1;
    const stopLoss = entry - sign * risk;
    const tp1 = entry + sign * risk * CONFIG.rrTP1;
    const tp2 = entry + sign * risk * CONFIG.rrTP2;

    if (![entry, stopLoss, tp1, tp2].every(value => valid(value) && value > 0)) {
      result.state = 'EN OBSERVACIÓN';
      result.summary = 'Los niveles calculados quedan fuera del rango válido.';
      result.reasons.push(result.summary);
      return result;
    }

    return {
      ...result,
      state: 'CONFIRMADA',
      ready: true,
      entryPrice: entry,
      stopLoss,
      tp1,
      tp2,
      summary: `Señal ${result.direction} confirmada al cierre de ${triggerTf}.`
    };
  }

  // Legacy records keep their original start; new signals cannot activate before they are reported.
  function activationStart(signal) {
    const closedAt = signal.created + (TF[signal.tf] || 300);
    const publishedAt = signal.publishedAt;
    return Number.isFinite(publishedAt)
      ? Math.max(closedAt, Math.floor(publishedAt / 60) * 60 + 60)
      : closedAt;
  }

  function verifyOutcome(signal, candles) {
    const start = activationStart(signal);
    const previous = signal.verifiedMinute ?? start - 60;
    let changed = false;
    let expected = previous + 60;
    for (const candle of candles) {
      if (candle.time < expected) continue;
      if (candle.time !== expected) {
        signal.state = 'NO VERIFICABLE';
        signal.ended = expected;
        return true;
      }
      if (signal.verifiedMinute == null) {
        signal.state = 'PENDIENTE';
        signal.activated = null;
      }
      signal.verifiedMinute = candle.time;
      expected += 60;
      changed = true;
      let entering = false;
      if (signal.state === 'PENDIENTE') {
        if (candle.time >= start + 30 * 60) {
          signal.state = 'NO ACTIVADA';
          signal.ended = candle.time;
          break;
        }
        if (candle.low > signal.entry || candle.high < signal.entry) continue;
        signal.state = 'ACTIVADA';
        signal.activated = candle.time;
        entering = candle.open !== signal.entry;
      }
      const long = signal.direction === 'LONG';
      const reaches = price => Number.isFinite(price) && price > 0 &&
        (long ? candle.high >= price : candle.low <= price);
      const stop = long ? candle.low <= signal.stop : candle.high >= signal.stop;
      const second = reaches(signal.target);
      const targetAfterEntry = !entering || (long ? candle.open < signal.entry : candle.open > signal.entry);
      const first = reaches(signal.tp1) &&
        (long ? signal.tp1 > signal.entry && signal.tp1 < signal.target
              : signal.tp1 < signal.entry && signal.tp1 > signal.target);
      if ((stop && (entering || second || (first && signal.tp1HitAt == null))) ||
          (second && !targetAfterEntry)) {
        signal.state = 'NO VERIFICABLE';
        signal.ended = candle.time;
        break;
      }
      if (first && targetAfterEntry && signal.tp1HitAt == null) signal.tp1HitAt = candle.time;
      if (stop || second) {
        signal.state = second ? 'OBJETIVO' : 'STOP';
        signal.ended = candle.time;
        break;
      }
    }
    return changed;
  }

  window.CryptolexuzSignalsEngine = Object.freeze({
    version: VERSION,
    CONFIG,
    TF,
    closedCandles,
    sma,
    ema,
    rsi,
    adx,
    atr,
    awesomeOscillator: ao,
    analyzeTimeframe,
    evaluateSignal, activationStart, verifyOutcome
  });

  window.dispatchEvent(new CustomEvent('cryptolexuz:signals-engine-ready', {
    detail: { version: VERSION }
  }));
})();
