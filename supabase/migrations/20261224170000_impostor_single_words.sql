-- Solo parole singole: rimosse quelle composte (con spazi)
delete from public.impostor_words where word ~ ' ';
