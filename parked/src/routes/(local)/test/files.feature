Feature: Image files in the browser

  @REQ-025
  Scenario Outline: Image files never leak or dangle
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When <action>
    Then <files>

    Examples:
      | action                                                                 | files                                                                 |
      | I replace panel 1's image and remove both its variants                 | the files of both images are deleted                                  |
      | I replace panel 1's image and delete panel 1                           | the files of both images are deleted                                  |
      | I delete the comic's cover                                             | the cover's files are deleted, and panel 1's are kept                 |
      | the AI fails panel 2's image while I use a character reference         | no file is added, and nothing stored changes                          |

  @REQ-036
  Scenario Outline: A missing image file shows a placeholder
    Given <setup>
    When I open <where>
    Then <check>

    Examples:
      | setup                                                   | where      | check                                                                         |
      | I made a comic whose image files the browser lost       | the viewer | the cover and panel 1 show the missing-image placeholder, not an empty frame  |
