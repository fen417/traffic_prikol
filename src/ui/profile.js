export const ACHIEVEMENTS=[
 ['firstRoad','Первый километр','First connection','Построить первую дорогу','Build your first road',s=>s.stats?.built>0],
 ['connected','Единый город','One city','Подключить три поселения','Connect three settlements',s=>s.towns?.filter(t=>t.connected).length>=3],
 ['trips100','Первый поток','First flow','Завершить 100 поездок','Complete 100 trips',s=>s.stats?.trips>=100],
 ['trips1000','Транспортный архитектор','Traffic architect','Завершить 1000 поездок','Complete 1,000 trips',s=>s.stats?.trips>=1000],
 ['goods100','Логистика','Logistics','Выполнить 100 доставок','Complete 100 deliveries',s=>s.stats?.goods>=100],
 ['bridge','Через реку','Across the river','Построить мост','Build a bridge',s=>s.roads?.some(r=>r.kind==='bridge')],
 ['tunnel','Под землёй','Underground','Построить тоннель','Build a tunnel',s=>s.roads?.some(r=>r.kind==='tunnel'||r.z<0)],
 ['stage8','Мегаполис','Metropolis','Достичь этапа 8 в кампании','Reach stage 8 in campaign',s=>s.mode==='campaign'&&s.stage>=8],
 ['bus','Общественный транспорт','Public transit','Перевезти 10 пассажиров','Carry 10 passengers',s=>s.stats?.transit>=10],
 ['rail','Железная дорога','Railway','Построить железнодорожный путь','Build a railway track',s=>s.transit?.tracks?.some(t=>t.kind==='rail')],
 ['metro','Метро','Metro','Построить линию метро','Build a metro line',s=>s.lines?.some(l=>l.kind==='metro')],
 ['transfer','Пересадка','Transfer','Выполнить 10 пересадок','Complete 10 transfers',s=>s.metrics?.transfers>=10],
 ['challenge','Инженер','Engineer','Победить в испытании','Win a challenge',s=>s.mode==='challenge'&&s.won],
 ['gold','Золотая развязка','Gold interchange','Получить три звезды','Earn three stars',s=>s.mode==='challenge'&&s.won&&s.rating?.stars===3],
 ['credit','Без долгов','Debt free','Погасить кредит','Repay a loan',s=>s.stats?.loanPaid>=24000&&s.loan===0]
];
export class Profile {
 constructor(storage=globalThis.localStorage){
    this.storage=storage;
    this.data={
      achievements:{
      },challenges:{
      },training:{
      },bestTrips:0,bestStage:1,peak:0
    };
    try{
      let d=JSON.parse(storage.getItem('interchange-profile-v1')||'{}');
      this.data={
        ...this.data,...d
      }
    }catch{
    }
  }
 update(s){
    if(!s)return [];
    let d=this.data,newly=[],changed=false;
    if(s.mode!=='sandbox'){
      for(let a of ACHIEVEMENTS){
        if(!d.achievements[a[0]]&&a[5](s)){
          d.achievements[a[0]]=Date.now();
          newly.push(a);
          changed=true
        }
      }
    }for(let [key,value] of [['bestTrips',s.stats.trips],['bestStage',s.stage],['peak',s.stats.peak]])if(s.mode!=='sandbox'&&value>d[key]){
      d[key]=value;
      changed=true
    }if(s.won&&['challenge','training'].includes(s.mode)){
      let key=s.mode==='challenge'?'challenges':'training',i=s.challenge,r=s.rating||{
        stars:1,score:65
      };
      if((d[key][i]?.score||0)<r.score){
        d[key][i]={
          score:r.score,stars:r.stars
        };
        changed=true
      }
    }if(changed)try{
      this.storage.setItem('interchange-profile-v1',JSON.stringify(d))
    }catch{
    }return newly
  }
}
