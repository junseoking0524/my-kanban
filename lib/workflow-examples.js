import {createNode,createProject,uid} from './workflow.js';
export const EXAMPLE_IDS=['example-clinic-content-v1','example-watch-review-v1','example-company-promotion-v1'];
// These are editable illustrations, never a claim about live project progress.
export function buildWorkExamples(){
 const specs=[
  {id:EXAMPLE_IDS[0],name:'예시 · 서울더원 블로그 발행',description:'설계 예시 · 실제 진행 상태가 아닙니다. 키워드 조사부터 검토·임시저장·발행 기록까지의 반복 흐름입니다. 시간은 조정 가능한 예시값입니다.',roles:['콘텐츠 담당','의료 검토 담당','디자인 담당','자동화'],steps:[
   ['키워드·레퍼런스 수집',0,25,'task','판교·성남 키워드와 참고 URL을 모으고 기존 글과 중복을 확인합니다.'],
   ['원고 초안 작성',0,50,'task','기존 문체와 서식을 참고해 도입부·본문·내부 링크를 정리합니다.'],
   ['의료 표현·광고 검토',1,30,'gate','의학적 내용과 광고 표현을 담당자가 확인합니다. 실제 심의 필요 여부도 별도로 검토합니다.'],
   ['이미지·서식 정리',2,35,'task','키컬러·이미지·인용구·강조·해시태그를 일관되게 배치합니다.'],
   ['최종 발행 승인',0,15,'gate','오탈자·링크·이미지·예약 안내를 마지막으로 확인합니다.'],
   ['네이버 임시저장',0,10,'task','임시저장 후 실제 편집 화면에서 줄바꿈과 이미지 순서를 확인합니다.'],
   ['발행·URL 기록',0,10,'task','발행일·URL·키워드를 시트에 기록하고 후속 업데이트를 남깁니다.']],
   blocked:2,blocker:'예시: 의료 검토 회신을 기다리는 상황입니다. 실제 상태에 맞게 변경하세요.',regions:[['자료 수집·초안 보조',[0,1]],['발행 후 기록 자동화 후보',[6]]]},
  {id:EXAMPLE_IDS[1],name:'예시 · 오복시보 시계 리뷰',description:'설계 예시 · 오복시보 리뷰를 반복 작성할 때 활용할 수 있는 체크 흐름입니다. 공식 스펙 확인과 최종 검토는 사람이 수행하며, 시간은 예시값입니다.',roles:['작성자','자료 확인','이미지·편집','자동화'],steps:[
   ['리뷰 모델·품번 선정',0,15,'task','한 편의 중심 모델과 주제를 정하고 한글·영문 브랜드명 및 품번을 기록합니다.'],
   ['공식 스펙·무브먼트 확인',1,35,'task','공식 홈페이지의 무브먼트·크기·방수 등 스펙과 확인 날짜·URL을 기록합니다.'],
   ['실사용 자료·사진 수집',0,30,'task','직접 확인한 경험과 참고 자료를 구분하고 사진의 사용 가능 여부를 확인합니다.'],
   ['오복시보 원고 작성',0,60,'task','도입·무브먼트·주요 스펙·사용감·정리 순으로 구성하고 기존 연재 문체를 유지합니다.'],
   ['사진·서식·링크 배치',2,25,'task','이미지 사이에 본문을 배치하고 인용구·강조·관련 글 링크를 정리합니다.'],
   ['정보·표현 최종 검토',1,20,'gate','품번·숫자·스펙 출처와 본문을 대조한 뒤 승인합니다.'],
   ['임시저장·발행 준비',0,10,'task','네이버 임시저장에서 가독성을 확인한 후 발행 준비를 합니다.'],
   ['발행 이력·후속 주제 기록',0,10,'task','글 URL·발행일·품번을 정리하고 후속 비교 주제를 기록합니다.']],
   regions:[['원고 구성·서식 보조',[3,4]],['발행 이력 정리 후보',[7]]]},
  {id:EXAMPLE_IDS[2],name:'예시 · 회사 상품 프로모션 운영',description:'설계 예시 · 상품 조건 확인부터 승인·플랫폼 등록·성과 집계·정산 검토까지의 일반 업무 흐름입니다. 실제 담당자·플랫폼·시간에 맞게 바꿔 사용하세요.',roles:['MD','거래처','승인 담당','운영·자동 집계'],steps:[
   ['월간 목표·상품 선정',0,30,'task','운영 플랫폼·일정·목표와 후보 상품을 정리합니다.'],
   ['거래처 조건 수집',1,40,'task','공급가·재고·배송·지원 조건을 받아 원본 자료와 함께 기록합니다.'],
   ['매입가·마진 계산',0,30,'task','매입원가·수수료·물류비·지원 조건을 반영해 손익을 확인합니다.'],
   ['판매·운영 조건 승인',2,20,'gate','가격·일정·손익·운영 리스크를 검토하고 확정합니다.'],
   ['프로모션 소재 준비',0,40,'task','상품 정보·배너·상세 내용·고객 안내를 준비합니다.'],
   ['플랫폼 등록·최종 확인',3,30,'task','플랫폼별 등록 후 가격·일정·재고·노출 상태를 확인합니다.'],
   ['매출·성과 집계',3,20,'task','주문·매출·전환 등 해당 플랫폼 지표를 집계하고 목표와 비교합니다.'],
   ['정산·개선점 검토',0,30,'gate','정산 내역을 대조하고 이슈와 다음 운영의 개선점을 기록합니다.']],
   blocked:3,blocker:'예시: 판매 조건 승인 대기입니다. 실제 승인 상태에 맞게 변경하세요.',regions:[['조건 정리·계산 보조',[1,2]],['실적 집계 자동화 후보',[6]]]}
 ];
 return specs.map(s=>{const p=createProject(s.name);p.id=s.id;p.description=s.description;p.roles=s.roles.map(name=>({id:uid(),name}));p.nodes=s.steps.map(([title,role,duration,kind,note],i)=>({...createNode(kind,80+(i%4)*290,90+Math.floor(i/4)*240),title,roleId:p.roles[role].id,duration,note,status:i===s.blocked?'blocked':'todo',blocker:i===s.blocked?s.blocker:''}));p.edges=p.nodes.slice(1).map((n,i)=>({id:uid(),from:p.nodes[i].id,to:n.id,label:p.nodes[i].kind==='gate'?'승인 후':''}));p.regions=s.regions.map(([name,indices])=>({id:uid(),name,mode:'candidate',nodeIds:indices.map(i=>p.nodes[i].id)}));return p;});
}
