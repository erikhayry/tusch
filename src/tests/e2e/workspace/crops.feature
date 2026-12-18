Feature: The crop inspector

  @REQ-472-2
  Scenario: A thumbnail opens the crop in a dialog
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px and activate the first character's thumbnail for panel 1
    Then a dialog shows the panel image with the crop marked, the full-body crop, a link to panel 1 and a "Fix crop" button
    And Escape closes it and focus is back on the thumbnail

  @REQ-101-1 @slow
  Scenario: The comic page shows each character's stored images
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then each character says "No images yet" and shows no crop
    When I generate an image for panel 1 and open the comic page again
    Then each character shows one head crop for panel 1, named after the character and the panel, at its own size
    And activating the first character's head crop shows its full-body crop in a dialog
    When I generate a new image for panel 1 and reload the comic page
    Then each character still shows one head crop for panel 1
    When I delete panel 1 on the comic's page
    Then each character says "No images yet" and shows no crop

  @REQ-219-1
  Scenario: A character crop can be fixed with AI
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I open the first character's crop for panel 1
    Then it offers "Fix crop" and no "Undo crop fix"
    When I fix the crop
    Then both stored crops are new files with new sizes, and the card still has one thumbnail for panel 1
    And the panel page shows the fixed head next to that character's lines

  @REQ-219-2
  Scenario: A crop fix can be undone one step
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    And I fixed the first character's crop for panel 1 twice
    When I reload the comic page and undo the crop fix
    Then the crops of the first fix are back, with no previous version
    And "Undo crop fix" is gone and focus is on "Fix crop"

  @REQ-219-3
  Scenario Outline: Crop fixes leave no stray files
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I <action>
    Then <files> are gone from storage, and the crops in use are kept

    Examples:
      | action                                                                                 | files                                   |
      | fix the first character's crop and undo the fix                                        | the fixed crop's files                  |
      | fix the first character's crop twice                                                   | the original crop's files               |
      | fix the first character's crop and delete panel 1                                      | the fixed crop's files and its previous |
      | replace panel 1's image, fix the first character's crop and restore the previous image | the fixed crop's files and its previous |

  @REQ-219-4
  Scenario Outline: A failed crop fix changes nothing
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I fix the first character's crop for panel 1 and the AI fails with "<marker>"
    Then I see <error>, both crops are unchanged and no "Undo crop fix" is offered

    Examples:
      | marker                  | error                                                           |
      | mock-error:rate-limit   | "AI provider rate limit reached, try again shortly"             |
      | mock-error:auth         | "OpenAI didn't accept the key, or no key and models are saved." |
      | mock-error:upstream     | "OpenAI couldn't answer just now."                              |
      | mock-error:invalid-crop | an error, never raw JSON                                        |

  @REQ-228-1
  Scenario: A second crop fix starts from the first fix
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    And I fixed the first character's crop for panel 1
    When I reload the comic page and fix the crop again
    Then both stored crops are smaller than after the first fix

  @REQ-228-2
  Scenario: The crop dialog marks the crop it shows
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I fix the first character's crop for panel 1 and reload the comic page
    Then the marks on the panel image in its dialog are where the fixed crops were cut
    When I undo the crop fix
    Then the marks are back where they were before the fix

  @REQ-647-1
  Scenario: The crop box moves and resizes by keyboard
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I open the first character's crop for panel 1
    And I move its head box right and make it taller with the arrow keys, then save the crop
    Then the head crop is cut at the moved box, and "Undo crop fix" brings back the one before

  @REQ-497-1
  Scenario: Saying a crop is not the character asks first
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px and activate the first character's thumbnail for panel 1
    And I press "Not this character" and then "Cancel"
    Then the dialog still shows the crop and the card still says "Appears in 2 panels"

  @REQ-497-2
  Scenario: Removing a wrong mark removes that panel from the character's card
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
    Then the dialog closes and the character's card says "Appears in 1 panel" with only the thumbnail for panel 2
    And the change is still there after I reload the page

  @REQ-497-3
  Scenario: Removing the last mark leaves the card empty
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
    Then the character's card says "No images yet"

  @REQ-497-4
  Scenario: A removed mark no longer shows next to the character's lines
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
    And I open panel 1
    Then the character's lines in that panel show no head image

  @REQ-497-5
  Scenario: A removed mark is no longer offered as a reference
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
    And I open panel 3 and open Generate
    Then the first character's reference chip offers the crop from panel 2 but not panel 1
