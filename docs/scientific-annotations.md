# Scientific annotations and publication legends

Scientific plots often need context beyond lines and points: an experimental threshold, a fitted equation, a label over a treatment group, or an arrow identifying a trend. Grapheox supports these as **ordinary JSON-safe chart options**. They work in the shared SVG/Canvas scene model, so you don't need to draw directly into either renderer.

These features are included in Grapheox **0.2.0 and newer**.

## Text, equations, significance and reference lines

```ts
import {createChart} from '@blcklab/grapheox';

const chart = createChart('#experiment', {
  data: [
    {time:0,removal:12,capacity:95},
    {time:10,removal:33,capacity:210},
    {time:20,removal:52,capacity:370},
  ],
  layers: [
    {id:'removal', type:'line', x:'time', y:'removal', color:'#2669bf'},
    {id:'capacity', type:'line', x:'time', y:'capacity', yAxis:'right', color:'#e05e44'},
  ],
  axes: {
    x:{scale:{type:'linear'},title:'Time',unit:'min'},
    y:{scale:{type:'linear'},title:'Removal',unit:'%'},
    yRight:{scale:{type:'linear'},title:'Capacity',unit:'mg/g'},
  },
  annotations: [
    {id:'threshold',type:'reference-line',axis:'y',value:50,text:'Target: 50%',dashed:true,color:'#64748b'},
    {id:'equation',type:'equation',at:{space:'screen',x:360,y:70},text:'y = 3.70x⁰·⁴'},
    {id:'letter',type:'significance',at:{space:'data',x:20,y:52},text:'a',offsetY:-14},
    {id:'arrow',type:'arrow',from:{space:'data',x:5,y:34},to:{space:'data',x:10,y:33},text:'Rapid uptake'},
  ],
});

chart.setData(nextMeasurements);
chart.setSpec(nextChartSpec); // May also replace annotations.
chart.destroy();
```

**Data space** maps numeric values and categorical labels through the corresponding chart scales. Data coordinates also work on the right Y-axis with `at.yAxis: 'right'`. **Screen space** is measured in chart CSS pixels from the top-left corner. It's available for non-Cartesian plots such as radial and donut charts, but you'll need to recalculate screen coordinates yourself if a responsive chart changes dimensions.

`reference-line` supports `axis: 'x' | 'y' | 'yRight'`, a scalar `value`, optional text, color, width and dashed styling. A line outside the current viewport is omitted instead of silently changing the scale. Arrows are line segments with a geometric arrowhead. Annotation IDs must be unique, and invalid coordinates or colors are rejected.

**Important scientific conventions:** `significance` merely draws a label. Grapheox does not calculate significance tests or group letters. `equation` prints literal Unicode text; this version does **not** typeset LaTeX, fractions, or arbitrary HTML. Compute a regression and its statistics separately; add the formatted result to the chart options.

## A custom legend in one chart

```ts
const legend = {
  title: 'Experimental treatments',
  position: 'top', // or 'bottom'
  boxed: true,
  columns: 2,
  items: [
    {group:'Control',label:'Measured',color:'#2669bf',symbol:'line'},
    {group:'MP',label:'Observed',color:'#e05e44',symbol:'diamond'},
  ],
} as const;

const chart = createChart('#chart', {
  type:'line', x:'time', series:['observed','predicted'],
  data: observations, legend,
});
```

Legend symbol choices are `line`, `square`, `circle`, `diamond`, and `triangle`. The engine reserves layout space for the legend. At the moment, explicit `legend` objects are supported by ordinary Cartesian charts; for radial or specialized plots use a figure-level legend.

## A shared legend across publication panels

```ts
import {composeSvgFigure} from '@blcklab/grapheox/figure';

const svg = composeSvgFigure([
  {panelLabel:'A',title:'Efficiency',data:efficiencyRows,spec:efficiencySpec},
  {panelLabel:'B',title:'Capacity',data:capacityRows,spec:capacitySpec},
], {
  title:'Adsorption experiments',
  columns:2,
  sharedDomains:{x:true},
  legend:{
    position:'bottom', boxed:true, columns:2,
    title:'Series and treatment groups',
    items:[
      {label:'MP',color:'#2669bf',symbol:'line'},
      {label:'NT',color:'#e05e44',symbol:'circle'},
    ],
  },
});
```

The SVG composer works headlessly in Node and escapes all labels. It produces one static publication figure; each independent browser chart remains interactive. Give each panel a stable `panelLabel` for conventional A/B/C figure labels.

## Limitations and best practices

- Text collision avoidance is not automatic for free-positioned annotations. Leave margins and preview at final export dimensions.
- The custom legend lays out entries in a bounded column grid and abbreviates labels that do not fit a column. Prefer short legend labels or fewer columns.
- This release does not provide dedicated equation typesetting, rich text, custom legend images, automatic statistical significance testing, or automatic leader-line placement.
- Dynamic `setData` keeps annotations aligned when expressed in data space. For screen-space annotations, update coordinates when the layout changes.
- SVG/Canvas share annotation geometry and styling, but native cross-browser output and accessibility still need verification before a stable release.

For a complete exportable example, run `node examples/publication/annotations.mjs` from the repository root. Synthetic demonstration data is used throughout.
