import { test, expect } from '@playwright/test'

test.use({ hasTouch: true })

test('frequency ticks fit both plots and a tap keeps the reading visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.locator('.phase-panel summary').click()
  const plots = page.locator('.plot').filter({ hasText: 'Frekvence [Hz]' })
  await expect(plots).toHaveCount(2)
  for (const plot of await plots.all()) {
    const graph = plot.locator('svg')
    const { width, height, ticks } = await graph.evaluate(svg => {
      const { left, width, height } = svg.getBoundingClientRect()
      const ticks = [...svg.querySelectorAll('g:has(.gridline) text')].map(text => {
        const box = text.getBoundingClientRect()
        return { label: text.textContent, left: box.left - left, right: box.right - left, top: box.top, bottom: box.bottom }
      })
      return { width, height, ticks }
    })
    for (const [i, tick] of ticks.entries()) {
      expect(tick.left).toBeGreaterThanOrEqual(0)
      expect(tick.right).toBeGreaterThan(tick.left)
      expect(tick.right).toBeLessThanOrEqual(width)
      const overlaps = ticks.slice(i + 1).filter(other =>
        tick.left < other.right && tick.right > other.left && tick.top < other.bottom && tick.bottom > other.top)
      expect(overlaps, `Labels overlapping ${tick.label}`).toEqual([])
    }
    expect(ticks.map(tick => tick.label)).toEqual(expect.arrayContaining(['20', '100', '1k', '10k', '20k']))
    await graph.tap({ position: { x: width - 5, y: height / 2 } })
    await expect(plot.locator('.plot-readout')).toContainText('20,000')
  }
})

test('inspection follows the rendered grid and keyboard without retuning the circuit', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Switch to English' }).click()
  const plot = page.locator('.plot').filter({ hasText: 'Frequency [Hz] · logarithmic' })
  await plot.scrollIntoViewIfNeeded()
  // Firefox includes the stroke in SVG bounds. The grid and pointer use different stroke widths.
  const center = (line: Element) => {
    const { x, y, width, height } = line.getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const tick = await plot.locator('line.gridline').nth(3).evaluate(center)
  await page.mouse.move(Math.round(tick.x), tick.y)
  const pointer = await plot.locator('.hoverline').evaluate(center)
  expect(Math.abs(pointer.x - tick.x)).toBeLessThanOrEqual(1)
  const probe = plot.getByRole('slider', { name: /Magnitude response/ })
  await probe.press('Home')
  await expect(probe).toHaveAttribute('aria-valuenow', '20')
  await probe.press('ArrowRight')
  expect(Number(await probe.getAttribute('aria-valuenow'))).toBeGreaterThan(20)
  await probe.press('End')
  await expect(probe).toHaveAttribute('aria-valuetext', /20,000.*Ideal RC/)
  await page.mouse.move(tick.x - 25, tick.y)
  await page.mouse.move(0, 0)
  await expect(probe).toHaveAttribute('aria-valuenow', '20000')
  await probe.press('ArrowLeft')
  expect(Number(await probe.getAttribute('aria-valuenow'))).toBeGreaterThan(19000)
  await expect(page.getByRole('slider', { name: 'Frequency f', exact: true })).toHaveAttribute('aria-valuetext', '306 Hz')
})

test('transient readings use the selected time between drawing samples', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('button', { name: 'Charging & energy' }).click()
  const time = page.getByRole('slider', { name: 'Time in time constants' })
  await time.fill('0.01')
  const voltage = page.getByRole('slider', { name: /Voltages across C and R/ })
  await voltage.focus()
  await expect(page.getByTestId('uc')).toHaveText('49.8 mV')
  await expect(voltage).toHaveAttribute('aria-valuetext', '0.01 · uC: 0.0498 · uR: 4.95')
  await page.getByRole('checkbox', { name: 'Normalize plots to U' }).check()
  await page.getByRole('combobox', { name: 'Process' }).selectOption('discharging')
  await time.fill('0.01')
  const current = page.getByRole('slider', { name: /Transition current/ })
  await current.focus()
  await expect(current).toHaveAttribute('aria-valuetext', '0.01 · i: -0.99')
})

test('inspection distinguishes calculated responses from missing spectrum data', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    // At 48 kHz with a 4096-point FFT, bins 2 to 17 span 23.44 to 199.22 Hz, with a gap at 100 Hz.
    let wet = false
    AnalyserNode.prototype.getFloatFrequencyData = function (bins) {
      bins.fill(-Infinity)
      bins.fill(wet ? -42 : -30, 2, 7)
      bins.fill(wet ? -39 : -30, 11, 18)
      wet = !wet
    }
  })
  await page.goto('./')
  await page.getByRole('slider', { name: 'Hlasitost' }).fill('0')
  await page.getByRole('combobox', { name: 'Ukázka' }).selectOption('sine')
  await page.getByRole('button', { name: 'Zapnout zvuk' }).click()
  const plot = page.locator('.plot').filter({ has: page.getByTestId('measured-response') })
  const probe = plot.getByRole('slider')
  const readout = plot.locator('.plot-readout')
  await probe.press('End')
  await expect(readout).toHaveText(/20,000 Hz · Ideální RC: -[\d.]+ · Digitální filtr: -[\d.]+ · Odhad ze spekter: bez dat/)
  await expect(probe).toHaveAttribute('aria-valuetext', await readout.innerText())
  await probe.press('Home')
  await expect(readout).toHaveText(/^20 Hz .*Odhad ze spekter: bez dat$/)

  await plot.scrollIntoViewIfNeeded()
  const [hundred, thousand] = await probe.locator('line.gridline').evaluateAll(lines => lines.slice(1, 3).map(line => {
    const { x, y, height } = line.getBoundingClientRect()
    return { x, y: y + height / 2 }
  }))
  const at155 = hundred.x + (thousand.x - hundred.x) * Math.log10(155 / 100)
  await page.touchscreen.tap(at155, hundred.y)
  await expect(readout).toHaveText(/Odhad ze spekter: -9$/)
  await expect(probe).toHaveAttribute('aria-valuetext', await readout.innerText())
  await page.touchscreen.tap(hundred.x, hundred.y)
  await expect(readout).toHaveText(/Odhad ze spekter: bez dat$/)
  const crosses = (x: number) => page.getByTestId('measured-response').evaluate((curve, x) => {
    const { top, bottom } = curve.getBoundingClientRect()
    for (let y = top; y <= bottom; y++) if (document.elementsFromPoint(x, y).includes(curve)) return true
    return false
  }, x)
  expect(await crosses(at155)).toBe(true)
  expect(await crosses(hundred.x)).toBe(false)

  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('button', { name: 'Set f to cutoff frequency' }).click()
  await probe.focus()
  await expect(readout).toContainText('Ideal RC: -3.01 · Digital filter: -3.01 · Spectrum estimate: no data')
  await page.getByRole('button', { name: 'Stop audio' }).click()
})
