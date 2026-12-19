-- Benim görünümünde hakediş alanları broker'a kalan toplamı gösterir.
-- Ofis toplamında aynı alanlar tüm komisyonu içerir.
create function public.broker_kazanc_ozeti(p_ofis boolean default false, p_bas date default null, p_bit date default null)
returns table (
  ay date, satis_adedi bigint, toplam_komisyon numeric, danisman_hakedis numeric, ofis_payi numeric,
  beklenen numeric, satis_hakedis numeric, kiralama_hakedis numeric,
  beklenen_ofis_payi numeric, beklenen_adet bigint, onay_bekleyen_adet bigint
)
language sql stable security definer set search_path = '' as $$
  with islemler as (
    select s.*,
      case when p_ofis then s.toplam_komisyon
        else s.ofis_payi + case when s.danisman_id = auth.uid() then s.danisman_hakedis else 0 end
      end as kazanc,
      case s.durum
        when 'onaylandi' then s.beklenen_tarih
        when 'tamamlandi' then (s.tamamlanma_tarihi at time zone 'Europe/Istanbul')::date
      end as gelir_tarihi
    from public.satis_komisyonlari s
    where public.aktif_kullanici() and public.is_broker()
  )
  select date_trunc('month', gelir_tarihi::timestamp)::date,
    count(*) filter (where durum = 'tamamlandi'),
    coalesce(sum(s.toplam_komisyon) filter (where durum = 'tamamlandi'), 0),
    coalesce(sum(kazanc) filter (where durum = 'tamamlandi'), 0),
    coalesce(sum(s.ofis_payi) filter (where durum = 'tamamlandi'), 0),
    coalesce(sum(kazanc) filter (where durum = 'onaylandi'), 0),
    coalesce(sum(kazanc) filter (where durum = 'tamamlandi' and islem_tipi = 'satis'), 0),
    coalesce(sum(kazanc) filter (where durum = 'tamamlandi' and islem_tipi = 'kiralama'), 0),
    coalesce(sum(s.ofis_payi) filter (where durum = 'onaylandi'), 0),
    count(*) filter (where durum = 'onaylandi'), 0::bigint
  from islemler s
  where gelir_tarihi is not null
    and (p_bas is null or gelir_tarihi >= p_bas) and (p_bit is null or gelir_tarihi < p_bit)
  group by 1
  union all
  select null::date, 0::bigint, null::numeric, 0::numeric, null::numeric,
    0::numeric, 0::numeric, 0::numeric, null::numeric, 0::bigint, count(*)
  from islemler where durum = 'onay_bekliyor'
  having public.aktif_kullanici() and public.is_broker();
$$;
revoke all on function public.broker_kazanc_ozeti(boolean,date,date) from public, anon;
grant execute on function public.broker_kazanc_ozeti(boolean,date,date) to authenticated;
