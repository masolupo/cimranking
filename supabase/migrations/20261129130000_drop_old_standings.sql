-- =====================================================================
-- Pulizia dopo il passaggio a OpenSkill (20261129120000): l'app pubblicata
-- calcola la classifica in lib/rating.ts e non usa più queste viste
-- (5 punti a vittoria, 1 a partecipazione).
-- =====================================================================

drop view public.overall_standings;
drop view public.game_standings;
