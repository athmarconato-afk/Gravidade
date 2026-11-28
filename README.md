# Gravidade no Espaço — Mito Desmistificado

Site educacional interativo em Português (Brasil) desenvolvido para desmistificar o mito **"Não existe gravidade no espaço?"**, combinando divulgação científica e simulações físicas em tempo real a 60 FPS com HTML5 Canvas e integrador Runge-Kutta de 4ª ordem (RK4).

## Seções e Laboratórios

- **Hero & Mini-Desafio:** teste rápido sobre a gravidade na Estação Espacial Internacional (ISS a 400 km: ~89% ou `8,69 m/s²`).
- **Explicação Científica:** imponderabilidade (queda livre contínua), explorador interativo da fórmula `g = (G · M) / (R + h)²` e ponte entre Newton e Einstein.
- **Laboratório 1 — Malha do Espaço-Tempo:** simulação 3D/perspectiva com 6 astros procedurais (Lua, Terra, Júpiter, Sol, Estrela de Nêutrons e Buraco Negro), lançamento de sondas por arraste, múltiplos astros, sistema binário e mapa de calor.
- **Laboratório 2 — Canhão de Newton:** simulador orbital de `0` a `12 km/s` com presets, vetores `Fg` e `v` em tempo real e feedback automático.
- **Laboratório 3 — Elevador Espacial:** comparação da gravidade de `0 km` até a órbita da Lua (`384.400 km`), curva do inverso do quadrado e peso em torre estática vs. órbita.
- **Quiz Final:** 4 perguntas de *Mito ou Verdade?* com explicação detalhada.

## Como Executar

Abra `index.html` diretamente no navegador ou sirva a pasta localmente:

```bash
python -m http.server 8000
```
