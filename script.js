const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

function describe(code, isDay = 1) {
  const day = isDay === 1;
  if (code === 0) return day ? ["Clear sky", "☀️"] : ["Clear night", "🌙"];
  if (code === 1) return day ? ["Mainly clear", "🌤️"] : ["Mainly clear", "🌙"];
  if (code === 2) return day ? ["Partly cloudy", "⛅"] : ["Partly cloudy", "☁️"];
  if (code === 3) return ["Overcast", "☁️"];
  if (code === 45 || code === 48) return ["Fog", "🌫️"];
  if (code >= 51 && code <= 57) return ["Drizzle", "🌦️"];
  if (code >= 61 && code <= 67) return ["Rain", "🌧️"];
  if (code >= 71 && code <= 77) return ["Snow", "❄️"];
  if (code >= 80 && code <= 82) return ["Rain showers", "🌧️"];
  if (code === 85 || code === 86) return ["Snow showers", "🌨️"];
  if (code >= 95) return ["Thunderstorm", "⛈️"];
  return ["Unknown", "❓"];
}


function formatTime(iso) {
  const [h, m] = iso.slice(11, 16).split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
}


function formatHour(iso) {
  const h = Number(iso.slice(11, 13));
  return `${h % 12 || 12} ${h >= 12 ? "PM" : "AM"}`;
}


function isRainCode(code) {
  return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
}

function buildRain() {
  const rainEl = document.getElementById("rain");
  for (let i = 0; i < 100; i++) {
    const drop = document.createElement("span");
    drop.style.left = Math.random() * 120 + "%";
    drop.style.animationDuration = 0.5 + Math.random() * 0.5 + "s";
    drop.style.animationDelay = -Math.random() * 2 + "s";
    drop.style.opacity = 0.3 + Math.random() * 0.5;
    rainEl.appendChild(drop);
  }
}

const $ = (id) => document.getElementById(id);
const form = $("searchForm");
const cityInput = $("cityInput");
const locBtn = $("locBtn");
const unitBtn = $("unitBtn");
const messageEl = $("message");
const choicesEl = $("choices");
const recentEl = $("recent");
const weatherEl = $("weather");


let unit = "celsius";       
let currentPlace = null;    
let requestId = 0;          


function setMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.classList.toggle("error", isError);
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Server error (" + res.status + ")");
  return res.json();
}

function placeLabel(p) {
  return [p.name, p.admin1, p.country].filter(Boolean).join(", ");
}


async function getPlaceName(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?${new URLSearchParams({
      latitude: lat,
      longitude: lon,
      localityLanguage: "en",
    })}`;
    const d = await getJson(url);
    return {
      name: d.locality || d.city || d.principalSubdivision || "Your location",
      admin1: d.principalSubdivision,
      country: d.countryName,
    };
  } catch {
    // if the name lookup fails, weather should still work
    return { name: "Your location" };
  }
}


function getRecent() {
  try {
    return JSON.parse(localStorage.getItem("recentPlaces")) || [];
  } catch {
    return [];
  }
}

function saveRecent(place) {
  const list = getRecent().filter(
    (p) => !(p.latitude === place.latitude && p.longitude === place.longitude)
  );
  list.unshift(place);
  try {
    localStorage.setItem("recentPlaces", JSON.stringify(list.slice(0, 5)));
  } catch {
  }
  renderRecent();
}

function renderRecent() {
  recentEl.innerHTML = "";
  getRecent().forEach((place) => {
    const btn = document.createElement("button");
    btn.textContent = place.name;

    const isCurrent =
      currentPlace &&
      currentPlace.latitude === place.latitude &&
      currentPlace.longitude === place.longitude;
    if (isCurrent) btn.classList.add("active");

    btn.onclick = () => loadWeather(place);
    recentEl.appendChild(btn);
  });
}

async function searchCity(name) {
  choicesEl.innerHTML = "";
  weatherEl.classList.add("hidden");

  if (!name.trim()) {
    setMessage("Please type a city name.", true);
    return;
  }

  setMessage("Searching...");
  try {
    const url = `${GEO_URL}?${new URLSearchParams({
      name: name.trim(),
      count: 5,
      language: "en",
      format: "json",
    })}`;
    const data = await getJson(url);

    if (!data.results || data.results.length === 0) {
      setMessage(`No city found for "${name}".`, true);
      return;
    }
    if (data.results.length === 1) {
      loadWeather(data.results[0]);
      return;
    }

    setMessage("Select the correct place:");
    data.results.forEach((r) => {
      const btn = document.createElement("button");
      btn.textContent = placeLabel(r);
      btn.onclick = () => loadWeather(r);
      choicesEl.appendChild(btn);
    });
  } catch (err) {
    setMessage("Could not search. Check your internet and try again.", true);
  }
}

async function loadWeather(place) {
  const myRequest = ++requestId;
  choicesEl.innerHTML = "";
  setMessage("Loading weather...");

  try {
    const url = `${WEATHER_URL}?${new URLSearchParams({
      latitude: place.latitude,
      longitude: place.longitude,
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
      hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
      temperature_unit: unit,
      timezone: "auto",
      forecast_days: 5,
    })}`;
    const data = await getJson(url);

    if (myRequest !== requestId) return; 

    currentPlace = place;
    showWeather(place, data);
    if (place.name !== "Your location") saveRecent(place);
    renderRecent();  
    setMessage("");
  } catch (err) {
    if (myRequest !== requestId) return;
    setMessage("Could not load weather. Try again.", true);
  }
}


function showWeather(place, data) {
  const c = data.current;
  const u = data.current_units;
  const [text, icon] = describe(c.weather_code, c.is_day);
  const deg = unit === "celsius" ? "°C" : "°F";
  document.body.classList.toggle("night", c.is_day === 0);
  document.body.classList.toggle("rainy", isRainCode(c.weather_code));

  $("placeName").textContent = placeLabel(place);
  $("icon").textContent = icon;
  $("temp").textContent = Math.round(c.temperature_2m) + deg;
  $("desc").textContent = text;
  $("feels").textContent = Math.round(c.apparent_temperature) + deg;
  $("humidity").textContent = c.relative_humidity_2m + u.relative_humidity_2m;
  $("wind").textContent = Math.round(c.wind_speed_10m) + " " + u.wind_speed_10m;

    
  $("sunrise").textContent = formatTime(data.daily.sunrise[0]);
  $("sunset").textContent = formatTime(data.daily.sunset[0]);

  
  const hourlyEl = $("hourly");
  hourlyEl.innerHTML = "";
  const hr = data.hourly;
  const nowHour = c.time.slice(0, 13); // e.g. "2026-12-11T14"
  let start = hr.time.findIndex((t) => t.slice(0, 13) === nowHour);
  if (start === -1) start = 0;

  for (let i = start; i < start + 12 && i < hr.time.length; i++) {
    const [, hIcon] = describe(hr.weather_code[i], hr.is_day[i]);

    const box = document.createElement("div");
    box.className = "hour";

    const label = document.createElement("div");
    label.textContent = i === start ? "Now" : formatHour(hr.time[i]);
    const ic = document.createElement("div");
    ic.className = "h-icon";
    ic.textContent = hIcon;
    const temp = document.createElement("div");
    temp.textContent = Math.round(hr.temperature_2m[i]) + "°";
    const rain = document.createElement("div");
    rain.className = "h-rain";
    rain.textContent = "💧 " + (hr.precipitation_probability[i] ?? 0) + "%";

    box.append(label, ic, temp, rain);
    hourlyEl.appendChild(box);
  }

  const forecastEl = $("forecast");
  forecastEl.innerHTML = "";
  data.daily.time.forEach((dateStr, i) => {
    const dayName = new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
      weekday: "short",
    });
    const [, dIcon] = describe(data.daily.weather_code[i]);

    const box = document.createElement("div");
    box.className = "day";

    const name = document.createElement("div");
    name.textContent = i === 0 ? "Today" : dayName;
    const ic = document.createElement("div");
    ic.className = "d-icon";
    ic.textContent = dIcon;
    const range = document.createElement("div");
    range.textContent =
      Math.round(data.daily.temperature_2m_max[i]) + "° / " +
      Math.round(data.daily.temperature_2m_min[i]) + "°";

    box.append(name, ic, range);
    forecastEl.appendChild(box);
  });

  weatherEl.classList.remove("hidden");
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  searchCity(cityInput.value);
});

unitBtn.addEventListener("click", () => {
  unit = unit === "celsius" ? "fahrenheit" : "celsius";
  unitBtn.textContent = unit === "celsius" ? "Switch to °F" : "Switch to °C";
  if (currentPlace) loadWeather(currentPlace); 
});

locBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setMessage("Your browser does not support location.", true);
    return;
  }

  setMessage("Getting your location...");

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      setMessage("Finding your place name...");
      const info = await getPlaceName(latitude, longitude);
      loadWeather({ ...info, latitude, longitude });
    },
    (err) => {
      if (err.code === 1) {
        setMessage(
          "Location is blocked. Click the 🔒 icon left of the address bar, set Location to Allow (or Reset permission), then click this button again.",
          true
        );
      } else if (err.code === 2) {
        setMessage("Your location is not available right now. Try again.", true);
      } else {
        setMessage("Location request timed out. Try again.", true);
      }
    },
    { timeout: 10000, maximumAge: 0 }
  );
});

buildRain();
renderRecent();
const last = getRecent()[0];
if (last) loadWeather(last);