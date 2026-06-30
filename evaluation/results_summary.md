# Evaluation Summary

Generated at: 2026-06-30T08:52:33.264Z

## Baseline Validation

| Map | Input | Success | Time (s) | Peak Queue | Edge Ratio |
| --- | --- | ---: | ---: | ---: | ---: |
| Three-Room Spine | Generated | 100% | 10.15 +/- 0.32 | 9.9 | 3.75 |
| Double Corridor Merge | Generated | 100% | 12.03 +/- 0.38 | 11 | 3.41 |
| Cross Hub | Generated | 100% | 11.48 +/- 0.2 | 18.9 | 6 |
| Bottleneck Bypass | Generated | 100% | 43.13 +/- 18.9 | 15.8 | 22.5 |
| Zigzag Escape | Generated | 100% | 12.69 +/- 0.28 | 11.7 | 5 |
| Atrium Ring | Generated | 100% | 26.41 +/- 2.32 | 8.3 | 15.55 |
| Braided Detour | Generated | 100% | 33.43 +/- 5.99 | 8.5 | 9.46 |
| Asymmetric Cascade | Generated | 100% | 27.86 +/- 2.91 | 10 | 16.66 |
| Manual Office | Manual | 100% | 11.55 +/- 1.03 | 7 | 4.46 |

## Ablation

| Map | Strategy | Time (s) | Peak Queue | Edge Ratio | Reroutes |
| --- | --- | ---: | ---: | ---: | ---: |
| bottleneck_bypass | Static-only | 22.41 +/- 0.43 | 24.1 | 29.94 | 0 |
| bottleneck_bypass | Cong. only | 32.27 +/- 0.93 | 16.4 | 20.37 | 245.8 |
| bottleneck_bypass | Cong.+density | 32.61 +/- 2.61 | 16 | 22.11 | 251.2 |
| bottleneck_bypass | Full adaptive | 43.13 +/- 18.9 | 15.8 | 22.5 | 328.7 |
| asymmetric_cascade | Static-only | 19.95 +/- 0.37 | 17.1 | 23.11 | 0 |
| asymmetric_cascade | Cong. only | 25.72 +/- 2.66 | 9.8 | 16.98 | 223.3 |
| asymmetric_cascade | Cong.+density | 26.25 +/- 2.5 | 9.8 | 17.37 | 227.4 |
| asymmetric_cascade | Full adaptive | 27.86 +/- 2.91 | 10 | 16.66 | 231.9 |

## Command Validation

- Passed: 10/10
- Accepted command cases: 8
- Rejected unsafe or underspecified cases: 2

## Runtime Interruption

- Success: 100%
- Time: 11.48 +/- 0.2s
- Peak queue: 18.9
- Reroutes: 48
