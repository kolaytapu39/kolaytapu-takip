begin;

-- A showing without a follow-up must leave existing customer reminders alone.
create or replace function public.gosterim_musteri_takibi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.takip_tarihi is null then
    if tg_op = 'UPDATE' and new.musteri_id = old.musteri_id and old.takip_tarihi is not null then
      update public.musteriler set sonraki_takip = null
      where id = new.musteri_id and sonraki_takip = old.takip_tarihi;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.musteri_id = old.musteri_id
    and new.takip_tarihi is not distinct from old.takip_tarihi then
    return new;
  end if;
  update public.musteriler set sonraki_takip = new.takip_tarihi
  where id = new.musteri_id;
  return new;
end;
$$;

-- Run under the showing writer's permissions so task RLS and ownership checks apply.
create function public.gosterim_donus_gorevi() returns trigger
language plpgsql set search_path = '' as $$
declare
  musteri_adi text;
begin
  select ad_soyad into strict musteri_adi from public.musteriler where id = new.musteri_id;
  insert into public.gorevler (baslik, tarih, danisman_id, musteri_id, portfoy_id, hatirlatma_aktif)
  values (left(musteri_adi, 200 - char_length(' – gösterim dönüşü')) || ' – gösterim dönüşü', new.takip_tarihi,
    new.danisman_id, new.musteri_id, new.portfoy_id, true);
  return new;
end;
$$;

create trigger gosterim_donus_gorevi after insert on public.gosterimler
for each row when (new.takip_tarihi is not null)
execute function public.gosterim_donus_gorevi();
revoke all on function public.gosterim_donus_gorevi() from public, anon, authenticated;

commit;
