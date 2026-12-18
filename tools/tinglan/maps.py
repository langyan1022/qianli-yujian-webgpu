"""Run with UE's PythonScript commandlet on a local scratch copy of Studio."""
import gc
from pathlib import Path

import unreal as ue

root = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
for directory, names in [
    ('Miaoyi', ['AMY_Face_BaseColor', 'AMY_Face_NormalGL', 'AMY_Face_Roughness',
                'AMY_Body_BaseColor', 'AMY_Body_NormalGL', 'AMY_Shoulders_BaseColor',
                'T_AMY_Eye', 'T_AMY_Lashes']),
    ('Weaves', ['T_'+weave+'_'+layer for weave in ('Peach', 'Bamboo', 'IndigoReed', 'WhiteReed')
                for layer in ('K', 'N')]),
]:
    for name in names:
        target = root / (name + '.png')
        if target.is_file():
            continue
        texture = ue.load_asset('/Game/Studio/' + directory + '/' + name)
        if not texture:
            raise ValueError(name)
        job = ue.AssetExportTask()
        job.object = texture
        job.filename = str(target)
        job.automated = True
        job.prompt = False
        job.replace_identical = True
        if not ue.Exporter.run_asset_export_task(job):
            raise RuntimeError(name)
        ue.log('Local map ' + name)
        del texture, job
        gc.collect()
        ue.SystemLibrary.collect_garbage()
