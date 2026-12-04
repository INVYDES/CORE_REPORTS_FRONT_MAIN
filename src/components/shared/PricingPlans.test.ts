import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PricingPlans from './PricingPlans.vue'
import i18n, { cambiarIdioma } from '../../i18n'

describe('PricingPlans', () => {
  beforeEach(() => {
    cambiarIdioma('es')
  })

  it('muestra los cinco planes con el plan de 10 usuarios destacado', () => {
    const wrapper = mount(PricingPlans, { global: { plugins: [i18n] } })
    const cards = wrapper.findAll('.price-card')

    expect(cards).toHaveLength(5)
    expect(wrapper.text()).toContain('Gratis')
    expect(wrapper.text()).toContain('$849')
    expect(wrapper.text()).toContain('$1,499')
    expect(wrapper.text()).toContain('$4,050')
    expect(wrapper.text()).toContain('A la medida')
    expect(wrapper.find('.price-card.featured').text()).toContain('10 usuarios')
    expect(wrapper.find('.price-card.featured').text()).toContain('Más elegido')

    const gratisText = cards[0]!.text()
    expect(gratisText).toContain('Actualizaciones automáticas')
    expect(gratisText).toContain('recomendación de técnico ejecutante')
    expect(gratisText).not.toContain('Soporte por correo')
    expect(gratisText).not.toContain('Onboarding')

    for (const card of cards.slice(1)) {
      const t = card.text()
      expect(t).toContain('Actualizaciones automáticas')
      expect(t).toContain('Soporte por correo')
      expect(t).toContain('Onboarding acompañado')
      expect(t).toContain('recomendación de técnico ejecutante')
    }
  })

  it('cambia los precios al ciclo anual y emite el plan seleccionado', async () => {
    const wrapper = mount(PricingPlans, { global: { plugins: [i18n] } })
    const botones = wrapper.findAll('.pricing-toggle button')

    await botones[1]!.trigger('click')

    expect(wrapper.text()).toContain('$9,339')
    expect(wrapper.text()).toContain('$16,489')
    expect(wrapper.text()).toContain('$44,550')

    await wrapper.findAll('.price-card')[1]!.find('.plan-cta').trigger('click')

    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
      plan: { codigo: 'usuarios_5' },
      ciclo: 'anual',
    })
  })
})
