// Imports: React hooks for state and side effects, plus the component styles
import { useEffect, useState } from 'react'
import './App.css'

// Base URL of the National Weather Service API
const API_BASE_URL = 'https://api.weather.gov'

// Cities the user can choose from (the National Weather Service only covers the United States)
const CITIES = [
  { name: 'Seattle, WA', latitude: 47.6062, longitude: -122.3321 },
  { name: 'New York, NY', latitude: 40.7128, longitude: -74.006 },
  { name: 'Chicago, IL', latitude: 41.8781, longitude: -87.6298 },
  { name: 'Miami, FL', latitude: 25.7617, longitude: -80.1918 }
]

// Text shown in the top bar for each possible status
const STATUS_MESSAGES = {
  loading: 'Loading forecast...',
  ready: 'Live from the National Weather Service',
  error: 'Connection problem'
}

function App() {
  // currentCity: the city whose forecast is on the screen, Seattle by default
  const [currentCity, setCurrentCity] = useState(CITIES[0])
  // status: tracks if the app is waiting ('loading'), has data ('ready') or failed ('error')
  const [status, setStatus] = useState('loading')
  // error: holds the error message to display, empty when there is no error
  const [error, setError] = useState('')
  // current: the live weather block (the first period from the API)
  const [current, setCurrent] = useState(null)
  // forecast: the next four upcoming weather blocks
  const [forecast, setForecast] = useState([])

  // Fetch the weather when the component loads and every time currentCity changes
  useEffect(() => {
    // Lets us cancel the requests if the city changes or the component is removed before they finish
    const controller = new AbortController()

    // React does not allow an async effect, so the async work lives in this inner function
    const loadWeather = async () => {
      try {
        // 1) First call: ask the API which forecast URL belongs to the selected city
        const pointResponse = await fetch(
          `${API_BASE_URL}/points/${currentCity.latitude},${currentCity.longitude}`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/geo+json' }
          }
        )

        // 2) Stop if the server did not answer correctly, then read the forecast URL
        if (!pointResponse.ok) {
          throw new Error(`Location request failed with status ${pointResponse.status}`)
        }
        const pointData = await pointResponse.json()
        const forecastUrl = pointData?.properties?.forecast
        if (!forecastUrl) {
          throw new Error('The API did not return a forecast URL')
        }

        // 3) Second call: ask for the forecast with the URL we just received
        const forecastResponse = await fetch(forecastUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/geo+json' }
        })

        // 4) Check the second response and take the list of time blocks
        if (!forecastResponse.ok) {
          throw new Error(`Forecast request failed with status ${forecastResponse.status}`)
        }
        const forecastData = await forecastResponse.json()
        const periods = forecastData?.properties?.periods ?? []
        if (periods.length === 0) {
          throw new Error('The forecast did not include any periods')
        }

        // 5) Update the state: current block, next four blocks and ready status
        setCurrent(periods[0])
        setForecast(periods.slice(1, 5))
        setStatus('ready')
      } catch (fetchError) {
        // A cancelled request is not a real failure (the user switched cities), so we ignore it
        if (fetchError.name === 'AbortError') return

        // Any other problem is logged and shown to the user
        console.error(`Weather request failed for ${currentCity.name}:`, fetchError)
        setError(`Unable to load the forecast for ${currentCity.name}. Please try again later.`)
        setStatus('error')
      }
    }

    // Defining the function is not enough: we must call it to start the requests
    loadWeather()

    // Cleanup: cancel the old request before loading a new city, or when the component is removed
    return () => {
      controller.abort()
    }
  }, [currentCity]) // Dependency array: run again every time the selected city changes

  // Runs when a city button is clicked: clears the old data, then selects the new city
  const handleCityChange = (city) => {
    // Clicking the city already on screen would not run the effect again, so do nothing
    if (city.name === currentCity.name) return

    setStatus('loading')
    setError('')
    setCurrent(null)
    setForecast([])
    setCurrentCity(city)
  }

  // Derived value: recalculated on every render from the latest status
  const statusText = STATUS_MESSAGES[status]

  return (
    <main className="dashboard">
      {/* Top bar: selected city name and current status */}
      <header className="topbar">
        <div>
          <p className="label">Weather Dashboard</p>
          <h1>{currentCity.name}</h1>
        </div>
        <p className="status">{statusText}</p>
      </header>

      {/* City picker: one button per city, built from the CITIES array */}
      <nav className="city-picker" aria-label="Choose a city">
        {CITIES.map((city) => {
          const isActive = city.name === currentCity.name

          return (
            <button
              key={city.name}
              type="button"
              className={isActive ? 'city-button active' : 'city-button'}
              aria-pressed={isActive}
              onClick={() => handleCityChange(city)}
            >
              {city.name}
            </button>
          )
        })}
      </nav>

      {/* Current conditions: real data when it exists, a placeholder while loading or after an error */}
      <section className="current-card">
        {current ? (
          <>
            <div>
              <p className="weather-label">{current.name}</p>
              <h2>
                {current.temperature}
                {current.temperatureUnit}
              </h2>
              <p className="summary">{current.shortForecast}</p>
            </div>

            {/* Extra details; the || fallback avoids empty boxes when a field is missing */}
            <div className="metrics">
              <div>
                <span>Wind</span>
                <strong>{current.windSpeed || 'Calm'}</strong>
              </div>
              <div>
                <span>Direction</span>
                <strong>{current.windDirection || 'N/A'}</strong>
              </div>
              <div>
                <span>Period</span>
                <strong>{current.isDaytime ? 'Day' : 'Night'}</strong>
              </div>
              <div>
                <span>Forecast</span>
                <strong>{current.temperatureUnit}</strong>
              </div>
            </div>
          </>
        ) : (
          <div>
            <p className="weather-label">Current conditions</p>
            <h2>{status === 'loading' ? '...' : '--'}</h2>
            <p className="summary">
              {error || 'Fetching the latest National Weather Service forecast.'}
            </p>
          </div>
        )}
      </section>

      {/* Next four forecast periods, or the error message if the request failed */}
      <section>
        <div className="section-heading">
          <h3>Next Forecasts</h3>
          <p>Directly from the National Weather Service</p>
        </div>

        {error ? (
          <p className="error-message">{error}</p>
        ) : (
          <div className="forecast-grid">
            {/* One card per period; the API number is unique, so it works as the key */}
            {forecast.map((item) => (
              <article className="forecast-card" key={item.number}>
                <span>{item.name}</span>
                <strong aria-hidden="true">
                  {item.temperature}
                  {item.temperatureUnit}
                </strong>
                <p>{item.shortForecast}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default App