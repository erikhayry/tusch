Feature: The cover, panels and characters on the comic page

  @REQ-011
  Scenario Outline: A cover can be generated with the variants the image format asks for
    Given I made a comic from the article "https://example.com/article"
    And it is "<format>" and has no cover
    When I ask for a new cover<and>
    Then <result>

    Examples:
      | format                 | and                                      | result                                                                      |
      | Portrait and landscape |                                          | a portrait and a landscape cover show                                       |
      | Landscape only         |                                          | only a landscape cover shows, and my library's card shows it                |
      | Portrait and landscape | , and the AI's first answer has no image | a portrait and a landscape cover show                                       |
      | Portrait and landscape | , and the landscape image fails          | only the portrait cover shows, with the error that the landscape one failed |
      | Portrait and landscape | , and no answer has an image             | a friendly error with details shows, and no cover or file is saved          |

  @REQ-012
  Scenario: A cover can be deleted
    Given I made a comic from the article "https://example.com/article"
    When I delete its whole cover
    Then the comic page shows no cover and offers "Add Cover"

  @REQ-013
  Scenario: A panel can be deleted
    Given I made a comic from the article "https://example.com/article"
    When I delete panel 2 on the comic's page
    Then the comic has one panel fewer, and panel 2 is the one that was panel 3

  @REQ-014
  Scenario: Characters show the panels they appear in, and preview a crop not stored yet
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character has a thumbnail for each panel it appears in, and previewing it shows the crop from the panel image

  @REQ-101-1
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
      | marker                  | error                                               |
      | mock-error:rate-limit   | "AI provider rate limit reached, try again shortly" |
      | mock-error:auth         | "API key is invalid or rejected"                    |
      | mock-error:upstream     | "AI provider request failed (HTTP 500): boom"       |
      | mock-error:invalid-crop | an error, never raw JSON                            |

  @REQ-047
  Scenario: Deleting a panel removes its character images
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I delete panel 1 on the comic's page
    Then the characters stay, without their images from panel 1 or those images' files
    And the panel image's file is gone
    And their images and files from panel 2 are kept
    And after a reload the images from panel 1 are still gone

  @REQ-280-1
  Scenario Outline: The comic page shows, creates and removes cover variants
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I open its comic page and <action>
    Then <result>

    Examples:
      | action                                                              | result                                                                                          |
      | look at its cover                                                   | the portrait cover shows with its "Portrait" caption, and only "Create landscape cover" is offered |
      | create the landscape cover                                          | both covers show with their captions, the portrait one is the same file as before, and no create button is left |
      | create the landscape cover and remove the portrait cover            | only the landscape cover is left, the portrait file is deleted, and "Delete Cover" applies      |
      | create the landscape cover after the portrait cover's file is gone  | no landscape cover is made, and the page shows no error                                         |
      | open it again after the portrait cover's file is gone               | the comic page opens without an error                                                           |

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
