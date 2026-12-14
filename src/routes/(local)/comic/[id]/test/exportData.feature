Feature: Exporting a comic's data from the comic page

  @REQ-90-1
  Scenario Outline: The comic page exports the comic data as one .json file
    Given I made a comic titled "<title>"
    When I open its comic page
    Then its header has an "Export comic data" link that downloads a file
    And the link saves one file, "<file>"

    Examples:
      | title                     | file                           |
      | My comic                  | My comic.json                  |
      |                           | Untitled comic.json            |
      | Who? A/B: "x" <y> \|z\|   | Who- A-B- -x- -y- -z-.json     |

  @REQ-90-2
  Scenario: The exported file is a versioned envelope with the images embedded
    Given I made a comic with a cover and an image for its first panel
    When I export its data from the comic page
    Then the file is a "tusch-comic" version 1 envelope whose comic is valid
    And its ids, characters, captions and dialogue are the stored ones
    And every image in it, cover, panels and character crops, is embedded as a data URL

  @REQ-90-3
  Scenario Outline: A missing image file is left out of the export
    Given I made a comic with a cover and an image for its first panel
    And the browser has lost <lost>
    When I export its data from the comic page
    Then <result>, and the file's comic is still valid

    Examples:
      | lost                                           | result                                                            |
      | its cover files                                | the comic has no cover but panel 1 keeps its image                |
      | the first character's head crop from panel 1   | that character image is left out, and panel 1 keeps its image     |

  @REQ-374-1
  Scenario: A comic with no panels can get its first panel from the comic page
    Given I made a comic from the article "https://example.com/article"
    And I deleted all its panels
    Then the Panels card says "No panels yet." with an "Add panel" button, and no panel list or strip hint
    When I press "Add panel" on the comic page and add it with the instruction "The cat steals the map"
    Then the new panel shows in the Panels card, and "No panels yet." and its button are gone, also after a reload
