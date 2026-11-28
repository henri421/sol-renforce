# Validation — stabilité interne d'un mur en terre armée (cas d'école)

Exercice classique d'enseignement : mur de 9 m, feuillards métalliques 100 × 5 mm, fy = 240 MPa,
Sv = 1,0 m, Sh = 1,25 m, premier lit à 0,5 m de la crête ; remblai φ = 36°, γ = 17 kN/m³, c = 0 ;
frottement sol-feuillard δ = 2φ/3 = 24°. Longueur variable de 13,5 m (en haut) à 11,9 m (en bas).
Méthode de l'énoncé : Ka de Rankine constant, zone active limitée par le coin de Rankine, coefficients
globaux de rupture et d'arrachement. Cas figé par `tests/validation-cas-ecole-terre-armee.test.ts`.

## Saisie dans l'outil

- Profil 1re génération à coefficients unitaires, γRt = γR,po = 1 : l'inverse du taux est le
  coefficient de sécurité global.
- La branche à coin de Rankine de l'outil (nappe « géosynthétique ») reproduit la méthode de
  l'énoncé, ramenée au mètre de parement : Tk = fy·A / Sh = 96 kN/m, η = 1, Rc = b / Sh = 0,08,
  kpo = tan δ / tan φ = 0,613.
- La branche « acier » de l'outil suit la gravité cohérente (K/Ka de 1,7 à 1,2, zone active 0,6 h /
  0,3 H, corrosion) : c'est une autre méthode, non comparable à l'énoncé.
- Longueur variable : un seul calcul avec L = 11,9 m (lit bas) et une longueur en crête de 13,5 m
  (`tests/g7-longueurs-variables.test.ts`) ; le test d'origine, un calcul par lit, reste en place.

## Résultats

| z (m) | L (m) | Lr | Le | T (kN/feuillard) | SF rupture | SF arrachement |
| --- | --- | --- | --- | --- | --- | --- |
| 0,5 | 13,5 | 4,33 | 9,17 | 2,76 | 43,5 | 2,52 |
| 1,5 | 13,3 | 3,82 | 9,48 | 8,28 | 14,5 | 2,60 |
| 2,5 | 13,1 | 3,31 | 9,79 | 13,79 | 8,70 | 2,69 |
| 3,5 | 12,9 | 2,80 | 10,10 | 19,31 | 6,21 | 2,77 |
| 4,5 | 12,7 | 2,29 | 10,41 | 24,83 | 4,83 | 2,86 |
| 5,5 | 12,5 | 1,78 | 10,72 | 30,34 | 3,95 | 2,94 |
| 6,5 | 12,3 | 1,27 | 11,03 | 35,86 | 3,35 | 3,03 |
| 7,5 | 12,1 | 0,76 | 11,34 | 41,38 | 2,90 | 3,11 |
| 8,5 | 11,9 | 0,25 | 11,65 | 46,89 | 2,56 | 3,20 |

L'outil et l'énoncé sont identiques à l'arrondi près sur les neuf lits. Reste : feuillards saisis directement en Rankine.
