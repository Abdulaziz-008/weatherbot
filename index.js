import 'dotenv/config';
import { Telegraf } from 'telegraf';
import axios from 'axios';

const botToken = process.env.TELEGRAM_TOKEN;
const lang = process.env.LANG || 'en';
const units = process.env.UNITS || 'metric';

if (!botToken) {
  console.error('⚠️ TELEGRAM_TOKEN kerak! .env faylga qo‘shing.');
  process.exit(1);
}

const bot = new Telegraf(botToken);

bot.start((ctx) =>
  ctx.reply(
    `Salom ${ctx.from.first_name || ''} 👋\n` +
      `Men sizga turli davlat va shaharlarning ob-havosini aytaman!\n\n` +
      `Shunchaki shahar nomini yozing:\n` +
      `🌍 Masalan: Tashkent, London, Tokyo\n\n` +
      `Yoki /help buyrug‘ini yozing.`
  )
);

bot.help((ctx) =>
  ctx.reply(
    '🧭 Foydalanish:\n' +
      '- Shunchaki shahar nomini yuboring: "Tashkent"\n' +
      '- Yoki /weather Berlin\n\n' +
      'Men sizga hozirgi harorat, shamol tezligi va ob-havoni aytaman 🌦️'
  )
);

// /weather komanda
bot.command('weather', async (ctx) => {
  const text = ctx.message.text.replace('/weather', '').trim();
  if (!text) return ctx.reply('Misol: /weather Tashkent');
  await handleWeatherRequest(ctx, text);
});

// Oddiy matn yuborilganda — shahar deb qabul qilamiz
bot.on('text', async (ctx) => {
  const city = ctx.message.text.trim();
  if (!city) return;
  await handleWeatherRequest(ctx, city);
});

// Joylashuv yuborilganda
bot.on('location', async (ctx) => {
  const loc = ctx.message.location;
  if (!loc) return ctx.reply('Joylashuv olinmadi.');
  try {
    const data = await getWeatherByCoords(loc.latitude, loc.longitude);
    await ctx.reply(formatWeatherMessage(data), { parse_mode: 'HTML' });
  } catch (err) {
    console.error(err);
    ctx.reply('❌ Xatolik yuz berdi.');
  }
});

async function handleWeatherRequest(ctx, city) {
  try {
    const weather = await getWeatherByCity(city);
    await ctx.reply(formatWeatherMessage(weather), { parse_mode: 'HTML' });
  } catch (e) {
    console.error(e.message);
    ctx.reply('❌ Shahar topilmadi yoki xatolik yuz berdi.');
  }
}

// --- 🔍 Open-Meteo API orqali shahar nomidan ob-havo olish ---
async function getWeatherByCity(city) {
  // 1) Geocoding (nomdan latitude/longitude topish)
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    city
  )}&count=1&language=${lang}`;
  const geoRes = await axios.get(geoUrl, { timeout: 5000 });

  if (!geoRes.data.results || geoRes.data.results.length === 0) {
    throw new Error('Shahar topilmadi');
  }

  const place = geoRes.data.results[0];
  const { latitude, longitude, name, country } = place;

  // 2) Ob-havo maʼlumotlari
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`;
  const wRes = await axios.get(weatherUrl, { timeout: 5000 });

  const weather = wRes.data.current_weather;
  return {
    name,
    country,
    temp: weather.temperature,
    wind: weather.windspeed,
    code: weather.weathercode,
    time: weather.time,
  };
}

// Joylashuv bo‘yicha (lat, lon)
async function getWeatherByCoords(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
  const res = await axios.get(url, { timeout: 5000 });
  const w = res.data.current_weather;
  return {
    name: 'Sizning joylashuvingiz',
    country: '',
    temp: w.temperature,
    wind: w.windspeed,
    code: w.weathercode,
    time: w.time,
  };
}

function formatWeatherMessage(data) {
  const emoji = getWeatherEmoji(data.code);
  return (
    `<b>${data.name}${data.country ? ', ' + data.country : ''}</b> ${emoji}\n\n` +
    `🌡️ Harorat: <b>${data.temp}°C</b>\n` +
    `💨 Shamol tezligi: <b>${data.wind} m/s</b>\n` +
    `🕓 Yangilangan vaqt: ${data.time}`
  );
}

function getWeatherEmoji(code) {
  if (code === 0) return '☀️';
  if ([1, 2].includes(code)) return '🌤️';
  if ([3].includes(code)) return '☁️';
  if ([45, 48].includes(code)) return '🌫️';
  if ([51, 53, 55].includes(code)) return '🌦️';
  if ([61, 63, 65].includes(code)) return '🌧️';
  if ([71, 73, 75].includes(code)) return '❄️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌈';
}

bot.launch().then(() => console.log('✅ Weather bot ishga tushdi!'));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));


// Abdullaziz