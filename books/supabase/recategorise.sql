-- One-off: swap the broad genres for specific ones.
-- Paste into Supabase → SQL Editor → Run. Safe to run more than once.
update public.books b set genre = v.genre
from (values
  ('Strangers',                              'Memoir'),
  ('Permanent Record',                       'Memoir'),
  ('Shoe Dog',                               'Memoir'),
  ('The Humans',                             'Literary fiction'),
  ('The Life Impossible',                    'Literary fiction'),
  ('Orbital',                                'Literary fiction'),
  ('More Days at the Morisaki Bookshop',     'Literary fiction'),
  ('Tomorrow, and Tomorrow, and Tomorrow',   'Literary fiction'),
  ('Norwegian Wood',                         'Literary fiction'),
  ('A Thousand Splendid Suns',               'Historical fiction'),
  ('The MANIAC',                             'Historical fiction'),
  ('Siddhartha',                             'Classics'),
  ('Origin',                                 'Thriller'),
  ('Inferno',                                'Thriller'),
  ('The Da Vinci Code',                      'Thriller'),
  ('The Lost Symbol',                        'Thriller'),
  ('Angels & Demons',                        'Thriller'),
  ('The Infinity Machine',                   'AI'),
  ('The Alignment Problem',                  'AI'),
  ('Do Androids Dream of Electric Sheep?',   'Sci-Fi'),
  ('In a Flight of Starlings',               'Science'),
  ('Behave',                                 'Mind and body'),
  ('Eat Your Ice Cream',                     'Mind and body'),
  ('The elephant in the brain',              'Mind and body'),
  ('Same as Ever',                           'Business and money'),
  ('The Creative Act',                       'Creativity'),
  ('Homo Deus',                              'Society')
) as v(title, genre)
where b.title = v.title;

select genre, count(*) from public.books group by genre order by genre;
