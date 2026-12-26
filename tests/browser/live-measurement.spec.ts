import { test, expect } from '@playwright/test'

test('running audio A/B changes the measured output, not just the button state', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('combobox', { name: 'Sound', exact: true }).selectOption('noise')
  await page.getByRole('button', { name: '▶ Start audio' }).click()
  const curve = page.getByTestId('measured-response')
  await expect(curve).toBeVisible()
  const meanY = () => curve.evaluate(node => {
    const points = [...(node.getAttribute('d') || '').matchAll(/[ML]([-\d.]+),([-\d.]+)/g)]
    return points.reduce((sum, point) => sum + Number(point[2]), 0) / points.length
  })
  await expect.poll(meanY).toBeGreaterThan(50)
  const filtered = await meanY()
  await page.getByRole('button', { name: 'A · Bypass', exact: true }).click()
  await expect.poll(meanY).toBeLessThan(filtered - 10)
  const bypass = await meanY()
  await page.getByRole('button', { name: 'B · Filtered', exact: true }).click()
  await expect.poll(meanY).toBeGreaterThan(bypass + 10)
  await page.getByRole('button', { name: 'Stop audio' }).click()
})

test('only the visible frequency plot samples the running audio', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto('./')
  const counter = await page.evaluateHandle(() => {
    let count = 0
    const read = AnalyserNode.prototype.getFloatFrequencyData
    AnalyserNode.prototype.getFloatFrequencyData = function (bins) {
      count++
      return read.call(this, bins)
    }
    return () => count
  })
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('combobox', { name: 'Sound', exact: true }).selectOption('noise')
  await page.getByRole('button', { name: '▶ Start audio' }).click()
  const curve = page.getByTestId('measured-response')
  await expect(curve).toBeVisible()
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  const reads = async () => {
    const before = await counter.evaluate(count => count())
    await page.clock.runFor(1200)
    return await counter.evaluate(count => count()) - before
  }
  const hide = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  const active = await reads()
  expect(active).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Charging & energy' }).click()
  expect(await reads()).toBe(0)
  await hide(true)
  await page.getByRole('button', { name: 'Audio & frequency' }).click()
  expect(await reads()).toBe(0)
  await expect(curve).toHaveCount(0)
  await hide(false)
  expect(await reads()).toBe(active)
  await hide(true)
  expect(await reads()).toBe(0)
  await hide(false)
  expect(await reads()).toBe(active)
  // The audio processor runs on its own clock and needs real samples for the curve.
  await page.clock.resume()
  await expect(curve).toBeVisible()
  await page.getByRole('button', { name: 'Stop audio' }).click()
  await page.clock.pauseAt(new Date('2026-01-01T02:00:00Z'))
  await hide(true)
  await hide(false)
  expect(await reads()).toBe(0)
  await expect(curve).toHaveCount(0)
})

test('spectrum updates preserve the plotted paths and selected legend text', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('combobox', { name: 'Sound', exact: true }).selectOption('noise')
  await page.getByRole('button', { name: '▶ Start audio' }).click()
  const curve = page.getByTestId('measured-response')
  await expect(curve).toBeVisible({ timeout: 15000 })
  const plot = page.locator('figure').filter({ has: curve })
  const before = await plot.evaluateHandle(figure => {
    const nodes = [...figure.querySelectorAll('svg path, .legend > span')]
    const range = document.createRange()
    range.selectNodeContents(figure.querySelector('.legend > span')!)
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    return { nodes, d: figure.querySelector('[data-testid="measured-response"]')!.getAttribute('d') }
  })
  // Wait for a real change in the measured spectrum, independent of the display refresh rate.
  await expect.poll(() => curve.getAttribute('d')).not.toBe(await before.evaluate(snapshot => snapshot.d))
  expect(await before.evaluate(({ nodes }) => ({
    retained: nodes.filter(node => node.isConnected).length,
    selection: window.getSelection()?.toString(),
  }))).toEqual({ retained: 6, selection: 'Ideal RC' })
  await page.getByRole('button', { name: 'Přepnout do češtiny' }).click()
  await expect(plot.locator('.legend > span')).toHaveText([
    'Ideální RC', 'Digitální filtr', 'Odhad ze spekter',
  ])
  await page.getByRole('button', { name: 'Zastavit zvuk' }).click()
  await expect(curve).toHaveCount(0)
})
