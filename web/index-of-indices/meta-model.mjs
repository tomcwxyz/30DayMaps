// A deliberately inspectable additive meta-index. Ratings 0/1/2, null = unknown.
export const criteria=[
 {id:'access',name:'Data access',rubric:['No public outputs verified','Public results, partial or conditional access','Complete index outputs publicly downloadable']},
 {id:'licence',name:'Reuse rights',rubric:['Reuse explicitly prohibited','Restricted reuse or permission required','Open reuse licence verified']},
 {id:'method',name:'Method transparency',rubric:['No method published','Method outline available','Detailed method and aggregation documented']},
 {id:'repro',name:'Reproducibility',rubric:['Reconstruction attempted and failed','Published aggregate independently reconstructed','Entire pipeline independently reproduced']},
 {id:'geography',name:'Geographical integrity',rubric:['Known material mismatch unresolved','Geographical caveats documented','Source geography and transformations independently checked']},
 {id:'participation',name:'Community influence',rubric:['Evidence that residents had no influence','Residents consulted','Residents demonstrably shaped indicators or weights']},
 {id:'uncertainty',name:'Uncertainty',rubric:['Known uncertainty concealed or ignored','Limitations or missingness explicitly documented','Quantified uncertainty or sensitivity results published']},
 {id:'originality',name:'Independence of evidence',rubric:['Entirely repackaged inputs without distinction','Input lineage partly documented','Input lineage and overlap independently assessed']}
];
// These are narrow project assessments of documented evidence, not publisher ratings.
// Unknown is intentionally not converted to zero.
export const initial={
 gpi:{access:[2,'Published national workbook accessed.'],method:[2,'Detailed technical methodology available.'],repro:[1,'Our overall rank reconstruction matches all areas within one rank.'],uncertainty:[1,'Technical methodology documents evidence-quality limitations.']},
 imd:{access:[2,'Official File 7 downloaded and joined.'],method:[2,'Official detailed technical report.'],licence:[2,'Government information under OGL, subject to third-party exceptions.']},
 cni:{method:[2,'Published methodology; open release announced, download not yet independently checked.']},
 sfi:{method:[1,'Public methodological description; full pipeline not yet audited.']},
 idaci:{access:[2,'Official File 7 contains scores and ranks.'],method:[1,'Official statistical release and technical report cover the supplementary measure.'],licence:[2,'Government information under OGL, subject to third-party exceptions.']},
 wimd:{access:[2,'Official overall/domain rank workbook downloaded; all 1,917 ranks joined.'],method:[2,'Detailed official technical report and domain chapters.'],licence:[2,'DataMapWales overall-rank layer explicitly uses OGL; this assessment applies to that output, not all inputs.'],uncertainty:[1,'Guidance documents indicator and geography changes and limits of comparability.']},
 lbn:{access:[1,'Local Trust publishes ward lists and maps.'],method:[2,'Local Trust documents the intersection of earlier IMD and CNI ranks.'],originality:[1,'Both source index families are named; full input overlap not audited.']},
 ppfi:{method:[2,'Version 2.1 user guide describes the domains and weights.'],uncertainty:[1,'User guide warns against comparing versions.'],originality:[1,'Published guide identifies national deprivation input series.']},
 ahah:{access:[2,'GeoDS publishes index, domains and component measurement data.'],licence:[2,'GeoDS dataset lists UK Open Government Licence; applies to published dataset.'],method:[2,'Version 5 calculation code and documentation published.'],uncertainty:[1,'Publisher describes routing assumptions and timing limitations.']},
 ukimd:{access:[2,'mySociety publishes downloadable composite dataset.'],method:[2,'Methodology and analysis describe national anchors and re-prediction.'],originality:[1,'Four national index inputs are identified.']},
 tpi:{access:[1,'Public dashboard and indicator list; complete dataset offered through packages.'],method:[2,'Detailed methodology published.'],uncertainty:[1,'Publisher describes missing data and changes affecting comparability.']}
};
export function evaluate(weights,ratings){
 const entries=Object.entries(weights);
 if(!entries.length||entries.some(([,w])=>!Number.isFinite(w)||w<0))throw Error('Weights must be finite and non-negative');
 const total=entries.reduce((s,[,w])=>s+w,0);
 if(!total)return null;
 let known=0,points=0;
 for(const [id,w] of entries){
  const r=ratings[id];
  if(r==null)continue;
  if(![0,1,2].includes(r))throw Error('Rating must be 0, 1, 2 or unknown');
  known+=w;points+=w*r/2;
 }
 return {coverage:100*known/total,knownScore:known?100*points/known:null,lower:100*points/total,upper:100*(points+total-known)/total,complete:known===total};
}
export function defaults(indices){
 return {weights:Object.fromEntries(criteria.map(c=>[c.id,1])),ratings:Object.fromEntries(indices.map(i=>[i.id,Object.fromEntries(criteria.map(c=>[c.id,initial[i.id]?.[c.id]?.[0]??null]))])),notes:Object.fromEntries(indices.map(i=>[i.id,Object.fromEntries(criteria.map(c=>[c.id,initial[i.id]?.[c.id]?.[1]??'']))]))};
}
