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
