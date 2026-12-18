// Local editor-only adapter, included after the fitting surface definition in a scratch copy.
// Export the visible surfaces of the dressed resident in her own coordinate system.
#include "Materials/MaterialInstanceDynamic.h"
#include "Engine/Texture.h"
#include "Misc/FileHelper.h"

void WriteFitting(USceneComponent* Root,const FString& Path)
{
    TArray<USceneComponent*> Nodes;
    Root->GetChildrenComponents(true,Nodes);
    FString Index;
    int32 Sequence=0;
    const auto World=Root->GetComponentTransform();
    for(auto* Child:Nodes){
        auto* Mesh=Cast<UAtelierSurface>(Child);
        if(!Mesh||!Mesh->IsVisible()||Mesh->bHiddenInGame)continue;
        auto Local=Mesh->GetComponentTransform().GetRelativeTransform(World);
        for(int32 Slot=0;Slot<Mesh->Pieces.Num();Slot++){
            if(!Mesh->HasSection(Slot)||!Mesh->DrawsSection(Slot))continue;
            const auto& Chunk=*Mesh->Pieces[Slot];
            if(!Chunk.Pose.P||!Chunk.Shape||!Chunk.Shape->Index.Num())continue;
            auto* Material=Cast<UMaterialInstanceDynamic>(Mesh->GetMaterial(Slot));
            auto& Map=Chunk.Shape->Map;
            auto& Tint=Chunk.Shape->Tint;
            auto& Triangle=Chunk.Shape->Index;
            auto& Points=*Chunk.Pose.P;
            if(!Points.Num())continue;
            const auto Name=FString::Printf(TEXT("section-%03d"),Sequence++);
            TArray<uint8> Bytes;
            auto Send=[&](const void* P,int32 Count){Bytes.Append(static_cast<const uint8*>(P),Count);};
            const int32 Size[]={Points.Num(),Triangle.Num()};
            Send(Size,sizeof(Size));
            for(int32 k=0;k<Points.Num();k++){
                const FVector3f V(Local.TransformPosition(FVector(Points[k])));
                const FVector3f N=Chunk.Pose.T?
                    FVector3f(Local.TransformVectorNoScale(FVector((*Chunk.Pose.T)[k].Z.ToFVector3f()))):
                    FVector3f::UpVector;
                const auto UV=Map.IsValidIndex(k)?Map[k]:FVector2f::ZeroVector;
                const auto Color=Tint.IsValidIndex(k)?Tint[k]:FColor::White;
                const uint8 RGBA[]={Color.R,Color.G,Color.B,Color.A};
                Send(&V,12);Send(&N,12);Send(&UV,8);Send(RGBA,4);
            }
            Send(Triangle.GetData(),4*Triangle.Num());
            FFileHelper::SaveArrayToFile(Bytes,*(Path/(Name+TEXT(".bin"))));
            Index+=FString::Printf(TEXT("%s %s %d %d %d %s"),*Name,*Mesh->GetName(),Slot,Size[0],Size[1],Material&&Material->Parent?*Material->Parent->GetName():TEXT("plain"));
            if(Material){
                for(const auto* Key:{TEXT("Tint"),TEXT("Thread"),TEXT("Petals"),TEXT("Leaves")}){
                    const auto C=Material->K2_GetVectorParameterValue(Key);
                    Index+=FString::Printf(TEXT(" %s=%.7f,%.7f,%.7f"),Key,C.R,C.G,C.B);
                }
                for(const auto* Key:{TEXT("Matte"),TEXT("Metal"),TEXT("Opacity"),TEXT("Sheen"),TEXT("Brocade"),TEXT("Repeat")})
                    Index+=FString::Printf(TEXT(" %s=%.7f"),Key,Material->K2_GetScalarParameterValue(Key));
                for(const auto* Key:{TEXT("Stitches"),TEXT("Relief")}){
                    auto* Texture=Material->K2_GetTextureParameterValue(Key);
                    if(Texture)Index+=FString::Printf(TEXT(" %s=%s"),Key,*Texture->GetName());
                }
            }
            Index+=TEXT("\n");
        }
    }
    FFileHelper::SaveStringToFile(Index,*(Path/TEXT("fitting.txt")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    UE_LOG(LogTemp,Display,TEXT("Tinglan dressed fitting %d sections"),Sequence);
}
